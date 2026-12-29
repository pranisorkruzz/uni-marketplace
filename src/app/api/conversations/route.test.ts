import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));
vi.mock("@/lib/cloudflare-ai", () => ({ classifyMessageSafety: vi.fn().mockResolvedValue(null), detectMessageSafetyConcern: vi.fn().mockReturnValue(null) }));

import { GET, POST } from "./route";
import { GET as getConversation } from "./[id]/route";
import { GET as getMessages, POST as postMessage } from "./[id]/messages/route";
import { POST as postSafety } from "./[id]/safety/route";
import { closeDb, query } from "@/lib/db";
import { createCategory, createCollege, createListing, createUser, deleteByIds } from "@/test/fixtures";

const runId = randomUUID().slice(0, 8);
let collegeA: { id: string };
let collegeB: { id: string };
let buyer: { id: string };
let seller: { id: string };
let thirdMember: { id: string };
let foreignMember: { id: string };
let ownListing: { id: string };
let foreignListing: { id: string };
const collegeIds: string[] = [];
const listingIds: string[] = [];
const conversationIds: string[] = [];
type RouteHandler = (request: never, context: never) => unknown;
const invoke = (handler: RouteHandler, request: Request, id?: string) => handler(request as never, (id ? { params: Promise.resolve({ id }) } : undefined) as never) as Promise<Response>;
const request = (body: unknown) => new Request("http://localhost/api/conversations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("Marketplace Conversations and Messages APIs with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    for (const slug of [`ca-${runId}`, `cb-${runId}`]) {
      const college = await createCollege({ name: slug, slug, city: "Kathmandu" });
      collegeIds.push(college.id);
      if (slug.startsWith("ca-")) collegeA = college; else collegeB = college;
    }
    buyer = await createUser({ name: "Buyer", email: `buyer-${runId}@example.com`, role: "MEMBER", collegeId: collegeA.id });
    seller = await createUser({ name: "Seller", email: `seller-${runId}@example.com`, role: "MEMBER", collegeId: collegeA.id });
    thirdMember = await createUser({ name: "Third", email: `third-${runId}@example.com`, role: "MEMBER", collegeId: collegeA.id });
    foreignMember = await createUser({ name: "Other", email: `other-${runId}@example.com`, role: "MEMBER", collegeId: collegeB.id });
    const categoryA = await createCategory({ name: `Books ${runId}`, slug: `books-${runId}`, collegeId: collegeA.id });
    const categoryB = await createCategory({ name: `Books B ${runId}`, slug: `books-b-${runId}`, collegeId: collegeB.id });
    ownListing = await createListing({ title: "A book", description: "A book", price: 500, condition: "GOOD", status: "AVAILABLE", photos: ["/book.jpg"], collegeId: collegeA.id, sellerId: seller.id, categoryId: categoryA.id });
    foreignListing = await createListing({ title: "Foreign book", description: "A book", price: 500, condition: "GOOD", status: "AVAILABLE", photos: [], collegeId: collegeB.id, sellerId: foreignMember.id, categoryId: categoryB.id });
    listingIds.push(ownListing.id, foreignListing.id);
  });
  beforeEach(() => { sessionState.current = { user: { id: buyer.id, role: "MEMBER", collegeId: collegeA.id } }; });
  afterAll(async () => {
    await deleteByIds("Conversation", conversationIds);
    await deleteByIds("Listing", listingIds);
    await query(`DELETE FROM "User" WHERE "collegeId" = ANY($1::text[])`, [collegeIds]);
    await query(`DELETE FROM "Category" WHERE "collegeId" = ANY($1::text[])`, [collegeIds]);
    await deleteByIds("College", collegeIds);
    await closeDb();
  });

  it("creates one conversation per Listing and buyer and persists Messages", async () => {
    const first = await invoke(POST, request({ listingId: ownListing.id, message: "Is this still available?" }));
    expect(first.status).toBe(201);
    const firstPayload = await first.json();
    conversationIds.push(firstPayload.conversation.id);
    const second = await invoke(POST, request({ listingId: ownListing.id, message: "Can we meet at the library?" }));
    expect(second.status).toBe(201);
    const secondPayload = await second.json();
    expect(secondPayload.conversation.id).toBe(firstPayload.conversation.id);
    expect(secondPayload.message.body).toBe("Can we meet at the library?");

    const inbox = await invoke(GET, new Request("http://localhost/api/conversations"));
    expect((await inbox.json()).conversations).toMatchObject([{ listing: { title: "A book", photos: ["/book.jpg"] }, otherParticipant: { name: "Seller" }, latestMessage: { body: "Can we meet at the library?" } }]);
    const messages = await invoke(getMessages, new Request(`http://localhost/api/conversations/${firstPayload.conversation.id}/messages`), firstPayload.conversation.id);
    const savedMessages = (await messages.json()).messages;
    expect(savedMessages.map((item: { body: string }) => item.body)).toEqual(["Is this still available?", "Can we meet at the library?"]);
    const polled = await invoke(getMessages, new Request(`http://localhost/api/conversations/${firstPayload.conversation.id}/messages?after=${savedMessages[0].id}`), firstPayload.conversation.id);
    expect((await polled.json()).messages.map((item: { body: string }) => item.body)).toEqual(["Can we meet at the library?"]);
  });

  it("blocks self-messaging and Listings from another College", async () => {
    expect((await invoke(POST, request({ listingId: ownListing.id, message: "Hello" }))).status).toBe(201);
    sessionState.current = { user: { id: seller.id, role: "MEMBER", collegeId: collegeA.id } };
    expect((await invoke(POST, request({ listingId: ownListing.id, message: "Buying my own book" }))).status).toBe(400);
    sessionState.current = { user: { id: buyer.id, role: "MEMBER", collegeId: collegeA.id } };
    expect((await invoke(POST, request({ listingId: foreignListing.id, message: "Hello" }))).status).toBe(404);
  });

  it("serves Conversation details only to its participants", async () => {
    const started = await invoke(POST, request({ listingId: ownListing.id, message: "Hello" }));
    const { conversation } = await started.json();
    conversationIds.push(conversation.id);
    const detail = await invoke(getConversation, new Request(`http://localhost/api/conversations/${conversation.id}`), conversation.id);
    expect(detail.status).toBe(200);
    expect((await detail.json()).conversation).toMatchObject({ listing: { title: "A book" }, otherParticipant: { name: "Seller" }, currentMemberId: buyer.id });
    sessionState.current = { user: { id: seller.id, role: "MEMBER", collegeId: collegeA.id } };
    expect((await invoke(getConversation, new Request(`http://localhost/api/conversations/${conversation.id}`), conversation.id)).status).toBe(200);
  });

  it("blocks a same-College Member who is not a participant", async () => {
    const started = await invoke(POST, request({ listingId: ownListing.id, message: "Hello" }));
    const { conversation } = await started.json();
    conversationIds.push(conversation.id);
    sessionState.current = { user: { id: thirdMember.id, role: "MEMBER", collegeId: collegeA.id } };
    expect((await invoke(getConversation, new Request(`http://localhost/api/conversations/${conversation.id}`), conversation.id)).status).toBe(404);
    expect((await invoke(getMessages, new Request("http://localhost/messages"), conversation.id)).status).toBe(404);
    expect((await invoke(postMessage, request({ message: "Intruding" }), conversation.id)).status).toBe(404);
  });

  it("lets a participant block the other person and rejects future messages", async () => {
    const started = await invoke(POST, request({ listingId: ownListing.id, message: "Hello" }));
    const { conversation } = await started.json();
    conversationIds.push(conversation.id);
    const blocked = await invoke(postSafety, request({ action: "BLOCK" }), conversation.id);
    expect(blocked.status).toBe(200);
    expect((await blocked.json()).blocked).toBe(true);
    const send = await invoke(postMessage, request({ message: "One more thing" }), conversation.id);
    expect(send.status).toBe(403);
    expect((await send.json()).error).toMatch(/unavailable/i);
    await query(`DELETE FROM "UserBlock" WHERE "blockerId" = $1 AND "blockedId" = $2`, [buyer.id, seller.id]);
  });

  it("allows Messages on a Reserved Listing but blocks inactive ones", async () => {
    const started = await invoke(POST, request({ listingId: ownListing.id, message: "Still available?" }));
    const { conversation } = await started.json();
    conversationIds.push(conversation.id);
    await query(`UPDATE "Listing" SET "status" = 'RESERVED', "updatedAt" = NOW() WHERE "id" = $1`, [ownListing.id]);
    try {
      expect((await invoke(postMessage, request({ message: "Can I pick it up tomorrow?" }), conversation.id)).status).toBe(201);
    } finally {
      await query(`UPDATE "Listing" SET "status" = 'SOLD', "updatedAt" = NOW() WHERE "id" = $1`, [ownListing.id]);
    }
    try {
      const reply = await invoke(postMessage, request({ message: "Following up" }), conversation.id);
      expect(reply.status).toBe(400);
      expect((await invoke(getMessages, new Request(`http://localhost/api/conversations/${conversation.id}/messages`), conversation.id)).status).toBe(200);
    } finally {
      await query(`UPDATE "Listing" SET "status" = 'AVAILABLE', "updatedAt" = NOW() WHERE "id" = $1`, [ownListing.id]);
    }
  });

  it("reports a Conversation without replacing active AI flags or flagging the reporter's own message", async () => {
    const started = await invoke(POST, request({ listingId: ownListing.id, message: "Buyer initial" }));
    const { conversation } = await started.json(); conversationIds.push(conversation.id);
    sessionState.current = { user: { id: seller.id, role: "MEMBER", collegeId: collegeA.id } };
    const reply = await invoke(postMessage, request({ message: "Seller reply" }), conversation.id);
    const { message } = await reply.json();
    await query(`UPDATE "Message" SET "safetyCategory" = 'ABUSIVE_LANGUAGE', "safetyReason" = 'Existing review' WHERE "id" = $1`, [message.id]);
    sessionState.current = { user: { id: buyer.id, role: "MEMBER", collegeId: collegeA.id } };
    const report = await invoke(postSafety, request({ action: "REPORT", reason: "Please review this exchange." }), conversation.id);
    expect(report.status).toBe(200);
    const safety = await query<{ safetyStatus: string; safetyReporterId: string }>(`SELECT "safetyStatus", "safetyReporterId" FROM "Conversation" WHERE "id" = $1`, [conversation.id]);
    expect(safety.rows[0]).toMatchObject({ safetyStatus: "REPORTED", safetyReporterId: buyer.id });
    const messages = await query<{ senderId: string; safetyCategory: string | null }>(`SELECT "senderId", "safetyCategory" FROM "Message" WHERE "conversationId" = $1 ORDER BY "createdAt", "id"`, [conversation.id]);
    expect(messages.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ senderId: buyer.id, safetyCategory: null }),
      expect.objectContaining({ senderId: seller.id, safetyCategory: "ABUSIVE_LANGUAGE" }),
    ]));
  });

  it("rejects suspended or pending Members and inactive Colleges", async () => {
    await query(`UPDATE "User" SET "status" = 'SUSPENDED' WHERE "id" = $1`, [buyer.id]);
    const activeConversation = await query<{ id: string }>(`SELECT "id" FROM "Conversation" WHERE "listingId" = $1 LIMIT 1`, [ownListing.id]);
    const conversationId = activeConversation.rows[0]?.id;
    expect(conversationId).toBeTruthy();
    try {
      expect((await invoke(GET, new Request("http://localhost/api/conversations"))).status).toBe(403);
      expect((await invoke(getConversation, new Request("http://localhost/conversation"), conversationId!)).status).toBe(403);
      expect((await invoke(getMessages, new Request("http://localhost/messages"), conversationId!)).status).toBe(403);
      expect((await invoke(postMessage, request({ message: "No access" }), conversationId!)).status).toBe(403);
    } finally {
      await query(`UPDATE "User" SET "status" = 'PENDING' WHERE "id" = $1`, [buyer.id]);
    }
    try {
      expect((await invoke(GET, new Request("http://localhost/api/conversations"))).status).toBe(403);
      expect((await invoke(getConversation, new Request("http://localhost/conversation"), conversationId!)).status).toBe(403);
      expect((await invoke(getMessages, new Request("http://localhost/messages"), conversationId!)).status).toBe(403);
      expect((await invoke(postMessage, request({ message: "Still no access" }), conversationId!)).status).toBe(403);
    } finally {
      await query(`UPDATE "User" SET "status" = 'ACTIVE' WHERE "id" = $1`, [buyer.id]);
    }
    await query(`UPDATE "College" SET "status" = 'PENDING' WHERE "id" = $1`, [collegeA.id]);
    try {
      expect((await invoke(GET, new Request("http://localhost/api/conversations"))).status).toBe(403);
    } finally {
      await query(`UPDATE "College" SET "status" = 'ACTIVE' WHERE "id" = $1`, [collegeA.id]);
    }
  });
});

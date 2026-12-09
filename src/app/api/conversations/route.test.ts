import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { GET, POST } from "./route";
import { GET as getConversation } from "./[id]/route";
import { GET as getMessages, POST as postMessage } from "./[id]/messages/route";
import { POST as postSafety } from "./[id]/safety/route";
import { prisma } from "@/lib/prisma";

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
      const college = await prisma.college.create({ data: { name: slug, slug, city: "Kathmandu", status: "ACTIVE" } });
      collegeIds.push(college.id);
      if (slug.startsWith("ca-")) collegeA = college; else collegeB = college;
    }
    buyer = await prisma.user.create({ data: { name: "Buyer", email: `buyer-${runId}@example.com`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id } });
    seller = await prisma.user.create({ data: { name: "Seller", email: `seller-${runId}@example.com`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id } });
    thirdMember = await prisma.user.create({ data: { name: "Third", email: `third-${runId}@example.com`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id } });
    foreignMember = await prisma.user.create({ data: { name: "Other", email: `other-${runId}@example.com`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeB.id } });
    const categoryA = await prisma.category.create({ data: { name: `Books ${runId}`, slug: `books-${runId}`, collegeId: collegeA.id } });
    const categoryB = await prisma.category.create({ data: { name: `Books B ${runId}`, slug: `books-b-${runId}`, collegeId: collegeB.id } });
    ownListing = await prisma.listing.create({ data: { title: "A book", description: "A book", price: 500, condition: "GOOD", status: "AVAILABLE", photos: ["/book.jpg"], collegeId: collegeA.id, sellerId: seller.id, categoryId: categoryA.id } });
    foreignListing = await prisma.listing.create({ data: { title: "Foreign book", description: "A book", price: 500, condition: "GOOD", status: "AVAILABLE", photos: [], collegeId: collegeB.id, sellerId: foreignMember.id, categoryId: categoryB.id } });
    listingIds.push(ownListing.id, foreignListing.id);
  });
  beforeEach(() => { sessionState.current = { user: { id: buyer.id, role: "MEMBER", collegeId: collegeA.id } }; });
  afterAll(async () => {
    await prisma.conversation.deleteMany({ where: { id: { in: conversationIds } } });
    await prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
    await prisma.user.deleteMany({ where: { collegeId: { in: collegeIds } } });
    await prisma.category.deleteMany({ where: { collegeId: { in: collegeIds } } });
    await prisma.college.deleteMany({ where: { id: { in: collegeIds } } });
    await prisma.$disconnect();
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
    await prisma.userBlock.deleteMany({ where: { blockerId: buyer.id, blockedId: seller.id } });
  });

  it("allows Messages on a Reserved Listing but blocks inactive ones", async () => {
    const started = await invoke(POST, request({ listingId: ownListing.id, message: "Still available?" }));
    const { conversation } = await started.json();
    conversationIds.push(conversation.id);
    await prisma.listing.update({ where: { id: ownListing.id }, data: { status: "RESERVED" } });
    try {
      expect((await invoke(postMessage, request({ message: "Can I pick it up tomorrow?" }), conversation.id)).status).toBe(201);
    } finally {
      await prisma.listing.update({ where: { id: ownListing.id }, data: { status: "SOLD" } });
    }
    try {
      const reply = await invoke(postMessage, request({ message: "Following up" }), conversation.id);
      expect(reply.status).toBe(400);
      expect((await invoke(getMessages, new Request(`http://localhost/api/conversations/${conversation.id}/messages`), conversation.id)).status).toBe(200);
    } finally {
      await prisma.listing.update({ where: { id: ownListing.id }, data: { status: "AVAILABLE" } });
    }
  });

  it("rejects suspended or pending Members and inactive Colleges", async () => {
    await prisma.user.update({ where: { id: buyer.id }, data: { status: "SUSPENDED" } });
    try {
      expect((await invoke(GET, new Request("http://localhost/api/conversations"))).status).toBe(403);
    } finally {
      await prisma.user.update({ where: { id: buyer.id }, data: { status: "PENDING" } });
    }
    try {
      expect((await invoke(GET, new Request("http://localhost/api/conversations"))).status).toBe(403);
    } finally {
      await prisma.user.update({ where: { id: buyer.id }, data: { status: "ACTIVE" } });
    }
    await prisma.college.update({ where: { id: collegeA.id }, data: { status: "PENDING" } });
    try {
      expect((await invoke(GET, new Request("http://localhost/api/conversations"))).status).toBe(403);
    } finally {
      await prisma.college.update({ where: { id: collegeA.id }, data: { status: "ACTIVE" } });
    }
  });
});

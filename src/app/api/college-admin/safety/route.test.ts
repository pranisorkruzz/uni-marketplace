import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { GET, PATCH } from "./route";
import { closeDb, query } from "@/lib/db";
import { createCategory, createCollege, createListing, createUser, deleteByIds } from "@/test/fixtures";

const runId = randomUUID().slice(0, 8);
let college: { id: string }; let otherCollege: { id: string };
let admin: { id: string }; let suspendedAdmin: { id: string }; let buyer: { id: string }; let buyer2: { id: string }; let seller: { id: string }; let foreignBuyer: { id: string }; let foreignSeller: { id: string };
let listing: { id: string }; let foreignListing: { id: string };
const conversationIds: string[] = []; const listingIds: string[] = []; const userIds: string[] = []; const collegeIds: string[] = [];
const call = (handler: unknown, request: Request) => Reflect.apply(handler as (...args: unknown[]) => unknown, undefined, [request]) as Promise<Response>;
const request = (method: string, body?: unknown) => new Request("http://localhost/api/college-admin/safety", { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) });
async function conversation(listingId: string, buyerId: string, sellerId: string, body: string, category: string) {
  const id = randomUUID().replaceAll("-", "").slice(0, 32);
  await query(`INSERT INTO "Conversation" ("id", "listingId", "buyerId", "sellerId", "updatedAt") VALUES ($1,$2,$3,$4,NOW())`, [id, listingId, buyerId, sellerId]);
  const messageId = randomUUID().replaceAll("-", "").slice(0, 32);
  await query(`INSERT INTO "Message" ("id", "conversationId", "senderId", "body", "safetyCategory", "safetyReason") VALUES ($1,$2,$3,$4,$5::"MessageSafetyCategory",'review')`, [messageId, id, buyerId, body, category]);
  conversationIds.push(id); return id;
}

describe("College Admin safety queue API", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    college = await createCollege({ name: `Safety ${runId}`, slug: `safety-${runId}`, city: "Kathmandu" });
    otherCollege = await createCollege({ name: `Foreign Safety ${runId}`, slug: `foreign-safety-${runId}`, city: "Pokhara" }); collegeIds.push(college.id, otherCollege.id);
    admin = await createUser({ name: "Admin", email: `safety-admin-${runId}@example.com`, role: "COLLEGE_ADMIN", collegeId: college.id });
    suspendedAdmin = await createUser({ name: "Suspended Admin", email: `suspended-admin-${runId}@example.com`, role: "COLLEGE_ADMIN", collegeId: college.id, status: "SUSPENDED" });
    buyer = await createUser({ name: "Buyer", email: `safety-buyer-${runId}@example.com`, role: "MEMBER", collegeId: college.id });
    buyer2 = await createUser({ name: "Second Buyer", email: `safety-buyer-two-${runId}@example.com`, role: "MEMBER", collegeId: college.id });
    seller = await createUser({ name: "Seller", email: `safety-seller-${runId}@example.com`, role: "MEMBER", collegeId: college.id });
    foreignBuyer = await createUser({ name: "Foreign Buyer", email: `foreign-buyer-${runId}@example.com`, role: "MEMBER", collegeId: otherCollege.id });
    foreignSeller = await createUser({ name: "Foreign Seller", email: `foreign-seller-${runId}@example.com`, role: "MEMBER", collegeId: otherCollege.id });
    userIds.push(admin.id, suspendedAdmin.id, buyer.id, buyer2.id, seller.id, foreignBuyer.id, foreignSeller.id);
    const category = await createCategory({ name: `Safety Category ${runId}`, slug: `safety-cat-${runId}`, collegeId: college.id });
    const foreignCategory = await createCategory({ name: `Foreign Category ${runId}`, slug: `foreign-cat-${runId}`, collegeId: otherCollege.id });
    listing = await createListing({ title: "Safety listing", description: "A listing", price: 1, condition: "GOOD", status: "AVAILABLE", photos: [], collegeId: college.id, sellerId: seller.id, categoryId: category.id });
    foreignListing = await createListing({ title: "Foreign listing", description: "A listing", price: 1, condition: "GOOD", status: "AVAILABLE", photos: [], collegeId: otherCollege.id, sellerId: foreignSeller.id, categoryId: foreignCategory.id }); listingIds.push(listing.id, foreignListing.id);
    await conversation(listing.id, buyer.id, seller.id, "flag one", "ABUSIVE_LANGUAGE");
    await conversation(listing.id, buyer2.id, seller.id, "flag two", "OFF_CAMPUS_MEETUP");
    await conversation(foreignListing.id, foreignBuyer.id, foreignSeller.id, "foreign flag", "ABUSIVE_LANGUAGE");
  });
  beforeEach(() => { sessionState.current = { user: { id: admin.id, role: "COLLEGE_ADMIN", collegeId: college.id } }; });
  afterAll(async () => {
    await deleteByIds("Conversation", conversationIds); await deleteByIds("Listing", listingIds); await deleteByIds("User", userIds);
    await query(`DELETE FROM "Category" WHERE "collegeId" = ANY($1::text[])`, [collegeIds]); await deleteByIds("College", collegeIds); await closeDb();
  });

  it("returns batched queue messages with category filtering and scoped detail", async () => {
    const all = await call(GET, new Request("http://localhost/api/college-admin/safety")); const allPayload = await all.json();
    expect(allPayload.conversations).toHaveLength(2); expect(allPayload.conversations.every((entry: { id: string }) => !conversationIds.slice(2).includes(entry.id))).toBe(true); expect(allPayload.conversations.every((entry: { messages: unknown[] }) => entry.messages.length === 1)).toBe(true);
    const filtered = await call(GET, new Request("http://localhost/api/college-admin/safety?category=OFF_CAMPUS_MEETUP"));
    const filteredPayload = await filtered.json(); expect(filteredPayload.conversations).toHaveLength(1); expect(filteredPayload.conversations[0].messages[0].safetyCategory).toBe("OFF_CAMPUS_MEETUP");
    const ownId = conversationIds[0];
    expect((await call(GET, new Request(`http://localhost/api/college-admin/safety?conversationId=${ownId}`))).status).toBe(200);
    const foreignId = conversationIds[2];
    expect((await call(GET, new Request(`http://localhost/api/college-admin/safety?conversationId=${foreignId}`))).status).toBe(404);
  });
  it("rejects Members and suspended College Admins", async () => {
    sessionState.current = { user: { id: buyer.id, role: "MEMBER", collegeId: college.id } };
    expect((await call(GET, new Request("http://localhost/api/college-admin/safety"))).status).toBe(403);
    sessionState.current = { user: { id: suspendedAdmin.id, role: "COLLEGE_ADMIN", collegeId: college.id } };
    expect((await call(GET, new Request("http://localhost/api/college-admin/safety"))).status).toBe(403);
  });
  it("dismisses flags and atomically suspends a participant", async () => {
    const dismissId = conversationIds[0];
    expect((await call(PATCH, request("PATCH", { conversationId: dismissId, action: "DISMISS" }))).status).toBe(200);
    expect((await call(PATCH, request("PATCH", { conversationId: dismissId, action: "DISMISS" }))).status).toBe(404);
    const suspendId = conversationIds[1];
    const result = await call(PATCH, request("PATCH", { conversationId: suspendId, action: "SUSPEND", memberId: buyer2.id }));
    expect(result.status).toBe(200); expect(await result.json()).toEqual({ status: "DISMISSED", suspended: true });
    expect((await query(`SELECT "status" FROM "User" WHERE "id" = $1`, [buyer2.id])).rows[0].status).toBe("SUSPENDED");
    expect((await call(PATCH, request("PATCH", { conversationId: suspendId, action: "SUSPEND", memberId: seller.id }))).status).toBe(404);
    await query(`UPDATE "User" SET "status" = 'ACTIVE' WHERE "id" = $1`, [buyer2.id]);
  });
  it("rejects invalid suspension participants", async () => {
    const openId = conversationIds[0]; await query(`UPDATE "Message" SET "safetyDismissedAt" = NULL WHERE "conversationId" = $1`, [openId]); await query(`UPDATE "Conversation" SET "safetyStatus" = 'FLAGGED' WHERE "id" = $1`, [openId]);
    expect((await call(PATCH, request("PATCH", { conversationId: openId, action: "SUSPEND", memberId: "outsider" }))).status).toBe(400);
  });
});

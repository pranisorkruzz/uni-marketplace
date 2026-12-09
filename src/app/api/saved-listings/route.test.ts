import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { GET, POST } from "./route";
import { DELETE } from "./[listingId]/route";
import { prisma } from "@/lib/prisma";

const runId = randomUUID().slice(0, 8);
const call = (handler: unknown, request: Request, context?: unknown) => Reflect.apply(handler as (...args: unknown[]) => unknown, undefined, context ? [request, context] : [request]) as Promise<Response>;
let college: { id: string };
let otherCollege: { id: string };
let member: { id: string };
let otherMember: { id: string };
let category: { id: string };
let listing: { id: string };
let foreignListing: { id: string };

describe("Saved Listing APIs", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    college = await prisma.college.create({ data: { name: `Saved ${runId}`, slug: `saved-${runId}`, city: "Kathmandu", status: "ACTIVE" } });
    otherCollege = await prisma.college.create({ data: { name: `Other ${runId}`, slug: `other-saved-${runId}`, city: "Pokhara", status: "ACTIVE" } });
    member = await prisma.user.create({ data: { name: "Save Member", email: `save-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: college.id } });
    otherMember = await prisma.user.create({ data: { name: "Other Member", email: `other-save-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: otherCollege.id } });
    category = await prisma.category.create({ data: { name: `Books ${runId}`, slug: `books-saved-${runId}`, collegeId: college.id } });
    const otherCategory = await prisma.category.create({ data: { name: `Other Books ${runId}`, slug: `books-other-${runId}`, collegeId: otherCollege.id } });
    listing = await prisma.listing.create({ data: { title: `Book ${runId}`, description: "A saved test listing.", price: 500, condition: "GOOD", status: "AVAILABLE", collegeId: college.id, sellerId: member.id, categoryId: category.id } });
    foreignListing = await prisma.listing.create({ data: { title: `Foreign ${runId}`, description: "A listing in another College.", price: 500, condition: "GOOD", status: "AVAILABLE", collegeId: otherCollege.id, sellerId: otherMember.id, categoryId: otherCategory.id } });
  });
  beforeEach(() => { sessionState.current = { user: { id: member.id, role: "MEMBER", collegeId: college.id } }; });
  afterAll(async () => {
    if (college && otherCollege) {
      await prisma.college.deleteMany({ where: { id: { in: [college.id, otherCollege.id] } } });
    }
    await prisma.$disconnect();
  });

  it("requires an active Member", async () => {
    sessionState.current = null;
    expect((await call(GET, new Request("http://localhost/api/saved-listings"))).status).toBe(401);
    sessionState.current = { user: { id: member.id, role: "COLLEGE_ADMIN", collegeId: college.id } };
    expect((await call(GET, new Request("http://localhost/api/saved-listings"))).status).toBe(403);
  });

  it("saves idempotently, lists only this Member's College saves, and removes idempotently", async () => {
    const saveRequest = () => new Request("http://localhost/api/saved-listings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId: listing.id }) });
    expect((await call(POST, saveRequest())).status).toBe(200);
    expect((await call(POST, saveRequest())).status).toBe(200);
    const foreignSave = await call(POST, new Request("http://localhost/api/saved-listings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId: foreignListing.id }) }));
    expect(foreignSave.status).toBe(404);
    const payload = await (await call(GET, new Request("http://localhost/api/saved-listings"))).json();
    expect(payload.savedListings).toHaveLength(1);
    expect(payload.savedListings[0]).toMatchObject({ id: listing.id, status: "AVAILABLE", member: { name: "Save Member" } });
    const context = { params: Promise.resolve({ listingId: listing.id }) };
    expect((await call(DELETE, new Request(`http://localhost/api/saved-listings/${listing.id}`, { method: "DELETE" }), context)).status).toBe(200);
    await call(DELETE, new Request(`http://localhost/api/saved-listings/${listing.id}`, { method: "DELETE" }), context);
    expect((await (await call(GET, new Request("http://localhost/api/saved-listings"))).json()).savedListings).toHaveLength(0);
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { GET as getOverview } from "./route";
import { DELETE as deleteCategory, GET as getCategories, PATCH as renameCategory, POST as createCategory } from "../categories/route";
import { GET as getMembers, PATCH as moderateMember } from "../members/route";
import { GET as getListings, PATCH as moderateListing } from "../listings/route";
import { closeDb, query } from "@/lib/db";
import { createCategory as insertCategory, createCollege, createListing, createUser, deleteByIds } from "@/test/fixtures";

const runId = randomUUID().slice(0, 8);
const context = { params: Promise.resolve({}) };
const call = (handler: unknown, request: Request) => Reflect.apply(handler as (...args: unknown[]) => unknown, undefined, [request, context]) as Promise<Response>;
const jsonRequest = (url: string, method: string, body?: unknown) => new Request(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
async function findUser(id: string) {
  const result = await query<{ status: string; statusReason: string | null; role: string; collegeId: string | null }>(
    `SELECT "status", "statusReason", "role", "collegeId" FROM "User" WHERE "id" = $1`,
    [id],
  );
  if (!result.rows[0]) throw new Error(`User ${id} not found`);
  return result.rows[0];
}
async function findListing(id: string) {
  const result = await query<{ status: string; reviewReason: string | null }>(
    `SELECT "status", "reviewReason" FROM "Listing" WHERE "id" = $1`,
    [id],
  );
  if (!result.rows[0]) throw new Error(`Listing ${id} not found`);
  return result.rows[0];
}
async function findCategory(id: string) {
  const result = await query<{ name: string; collegeId: string | null }>(
    `SELECT "name", "collegeId" FROM "Category" WHERE "id" = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

let collegeA: { id: string; name: string };
let collegeB: { id: string; name: string };
let memberA: { id: string; name: string };
let memberB: { id: string; name: string };
let pendingMember: { id: string };
let categoryA: { id: string; name: string };
let categoryB: { id: string; name: string };
let defaultCategory: { id: string; name: string };
let listingA: { id: string; title: string };
let listingB: { id: string; title: string };
const listingIds: string[] = [];
const categoryIds: string[] = [];
const emails: string[] = [];

describe("Platform Admin overview and cross-College moderation with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    collegeA = await createCollege({ name: `Platform A ${runId}`, slug: `platform-a-${runId}`, city: "Kathmandu" });
    collegeB = await createCollege({ name: `Platform B ${runId}`, slug: `platform-b-${runId}`, city: "Pokhara" });
    const memberEmailA = `platform-member-a-${runId}@example.edu.np`;
    const memberEmailB = `platform-member-b-${runId}@example.edu.np`;
    const pendingEmail = `platform-member-pending-${runId}@example.edu.np`;
    emails.push(memberEmailA, memberEmailB, pendingEmail);
    memberA = await createUser({ name: `Platform Member A ${runId}`, email: memberEmailA, role: "MEMBER", collegeId: collegeA.id });
    memberB = await createUser({ name: `Platform Member B ${runId}`, email: memberEmailB, role: "MEMBER", collegeId: collegeB.id });
    pendingMember = await createUser({ name: `Platform Pending ${runId}`, email: pendingEmail, role: "MEMBER", status: "PENDING", collegeId: collegeA.id });
    categoryA = await insertCategory({ name: `Platform Books A ${runId}`, slug: `platform-books-a-${runId}`, collegeId: collegeA.id });
    categoryB = await insertCategory({ name: `Platform Gear B ${runId}`, slug: `platform-gear-b-${runId}`, collegeId: collegeB.id });
    defaultCategory = await insertCategory({ name: `Platform Default ${runId}`, slug: `platform-default-${runId}`, collegeId: null });
    categoryIds.push(categoryA.id, categoryB.id, defaultCategory.id);
    listingA = await createListing({ title: `Platform Listing A ${runId}`, description: "A Listing in College A.", price: 450, condition: "GOOD", photos: ["/uploads/listing-a.jpg"], meetupSpot: "Library entrance", status: "AVAILABLE", collegeId: collegeA.id, sellerId: memberA.id, categoryId: categoryA.id });
    listingB = await createListing({ title: `Platform Listing B ${runId}`, description: "A Listing in College B.", price: 950, condition: "LIKE_NEW", photos: [], status: "RESERVED", collegeId: collegeB.id, sellerId: memberB.id, categoryId: categoryB.id });
    listingIds.push(listingA.id, listingB.id);

  });

  beforeEach(() => { sessionState.current = { user: { id: "platform-admin-session", role: "PLATFORM_ADMIN", collegeId: null } }; });
  afterAll(async () => {
    await deleteByIds("Listing", listingIds);
    await deleteByIds("Category", categoryIds);
    await query(`DELETE FROM "User" WHERE "email" = ANY($1::text[])`, [emails]);
    await deleteByIds("College", [collegeA.id, collegeB.id]);
    await closeDb();
  });

  it("reports live platform-wide counts for Colleges, Members, and Listings", async () => {
    const countsResult = await query<{
      colleges: number;
      members: number;
      listings: number;
      activeColleges: number;
      activeMembers: number;
      availableListings: number;
    }>(
      `SELECT
         (SELECT COUNT(*)::int FROM "College") AS "colleges",
         (SELECT COUNT(*)::int FROM "User" WHERE "role" = 'MEMBER') AS "members",
         (SELECT COUNT(*)::int FROM "Listing") AS "listings",
         (SELECT COUNT(*)::int FROM "College" WHERE "status" = 'ACTIVE') AS "activeColleges",
         (SELECT COUNT(*)::int FROM "User" WHERE "role" = 'MEMBER' AND "status" = 'ACTIVE') AS "activeMembers",
         (SELECT COUNT(*)::int FROM "Listing" WHERE "status" = 'AVAILABLE') AS "availableListings"`,
    );
    const { colleges, members, listings, activeColleges, activeMembers, availableListings } = countsResult.rows[0];
    const response = await call(getOverview, new Request("http://localhost/api/platform/overview"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      counts: { colleges, members, listings },
      active: { colleges: activeColleges, members: activeMembers, listings: availableListings },
    });
  });

  it("adds, renames, and removes default global Categories", async () => {
    const list = await (await call(getCategories, new Request("http://localhost/api/platform/categories"))).json();
    const ids = list.categories.map((category: { id: string }) => category.id);
    expect(ids).toContain(defaultCategory.id);
    expect(ids).not.toContain(categoryA.id);

    const createdResponse = await call(createCategory, jsonRequest("http://localhost/api/platform/categories", "POST", { name: `Platform Supplies ${runId}` }));
    expect(createdResponse.status).toBe(201);
    const created = (await createdResponse.json()).category;
    categoryIds.push(created.id);
    expect(await findCategory(created.id)).toMatchObject({ name: `Platform Supplies ${runId}`, collegeId: null });

    const duplicate = await call(createCategory, jsonRequest("http://localhost/api/platform/categories", "POST", { name: `platform supplies ${runId}` }));
    expect(duplicate.status).toBe(409);

    const renamed = await call(renameCategory, jsonRequest("http://localhost/api/platform/categories", "PATCH", { categoryId: created.id, name: `Platform Stationery ${runId}` }));
    expect(renamed.status).toBe(200);
    expect(await findCategory(created.id)).toMatchObject({ name: `Platform Stationery ${runId}` });

    const foreignRename = await call(renameCategory, jsonRequest("http://localhost/api/platform/categories", "PATCH", { categoryId: categoryA.id, name: `Hijacked ${runId}` }));
    expect(foreignRename.status).toBe(404);

    const guardedListing = await createListing({ title: `Guarded ${runId}`, description: "A Listing that keeps its Category in use.", price: 100, condition: "FAIR", photos: [], status: "AVAILABLE", collegeId: collegeA.id, sellerId: memberA.id, categoryId: created.id });
    listingIds.push(guardedListing.id);
    const inUse = await call(deleteCategory, jsonRequest("http://localhost/api/platform/categories", "DELETE", { categoryId: created.id }));
    expect(inUse.status).toBe(409);
    await query(`DELETE FROM "Listing" WHERE "id" = $1`, [guardedListing.id]);
    listingIds.splice(listingIds.indexOf(guardedListing.id), 1);

    const deleted = await call(deleteCategory, jsonRequest("http://localhost/api/platform/categories", "DELETE", { categoryId: created.id }));
    expect(deleted.status).toBe(200);
    expect(await findCategory(created.id)).toBeNull();
    categoryIds.splice(categoryIds.indexOf(created.id), 1);
  });

  it("inspects and moderates Members in any College", async () => {
    const list = await (await call(getMembers, new Request("http://localhost/api/platform/members"))).json();
    const ids = list.members.map((member: { id: string }) => member.id);
    expect(ids).toContain(memberA.id);
    expect(ids).toContain(memberB.id);
    expect(list.members.find((member: { id: string }) => member.id === memberB.id).college.name).toBe(collegeB.name);

    const suspended = await call(moderateMember, jsonRequest("http://localhost/api/platform/members", "PATCH", { memberId: memberB.id, action: "SUSPEND", reason: "Reported for spam." }));
    expect(suspended.status).toBe(200);
    expect(await findUser(memberB.id)).toMatchObject({ status: "SUSPENDED", statusReason: "Reported for spam." });

    const removed = await call(moderateMember, jsonRequest("http://localhost/api/platform/members", "PATCH", { memberId: memberA.id, action: "REMOVE", reason: "Policy violation." }));
    expect(removed.status).toBe(200);
    expect(await findUser(memberA.id)).toMatchObject({ status: "REMOVED", statusReason: "Policy violation." });

    const pendingSuspended = await call(moderateMember, jsonRequest("http://localhost/api/platform/members", "PATCH", { memberId: pendingMember.id, action: "SUSPEND" }));
    expect(pendingSuspended.status).toBe(200);
    expect(await findUser(pendingMember.id)).toMatchObject({ status: "SUSPENDED" });

    const repeatedRemoval = await call(moderateMember, jsonRequest("http://localhost/api/platform/members", "PATCH", { memberId: memberA.id, action: "REMOVE" }));
    expect(repeatedRemoval.status).toBe(404);
  });

  it("inspects and removes Listings in any College", async () => {
    const list = await (await call(getListings, new Request("http://localhost/api/platform/listings"))).json();
    const ids = list.listings.map((listing: { id: string }) => listing.id);
    expect(ids).toContain(listingA.id);
    expect(ids).toContain(listingB.id);
    expect(list.listings.find((listing: { id: string }) => listing.id === listingB.id).college.name).toBe(collegeB.name);
    expect(list.listings.find((listing: { id: string }) => listing.id === listingA.id)).toMatchObject({
      description: "A Listing in College A.",
      photos: ["/uploads/listing-a.jpg"],
      meetupSpot: "Library entrance",
      member: { id: memberA.id, name: memberA.name, status: "REMOVED" },
    });
    expect(list.listings.find((listing: { id: string }) => listing.id === listingA.id).createdAt).toEqual(expect.any(String));

    const removed = await call(moderateListing, jsonRequest("http://localhost/api/platform/listings", "PATCH", { listingId: listingA.id, action: "REMOVE", reason: "Prohibited Listing." }));
    expect(removed.status).toBe(200);
    expect(await findListing(listingA.id)).toMatchObject({ status: "REMOVED", reviewReason: "Prohibited Listing." });

    const suspended = await call(moderateListing, jsonRequest("http://localhost/api/platform/listings", "PATCH", { listingId: listingB.id, action: "SUSPEND" }));
    expect(suspended.status).toBe(200);
    expect(await findListing(listingB.id)).toMatchObject({ status: "SUSPENDED", reviewReason: "Suspended by platform moderation." });

    const repeatedRemoval = await call(moderateListing, jsonRequest("http://localhost/api/platform/listings", "PATCH", { listingId: listingA.id, action: "REMOVE" }));
    expect(repeatedRemoval.status).toBe(404);
  });

  it("denies every platform moderation route to non-Platform Admins", async () => {
    sessionState.current = { user: { id: memberA.id, role: "COLLEGE_ADMIN", collegeId: collegeA.id } };
    const requests = [
      call(getOverview, new Request("http://localhost/api/platform/overview")),
      call(getCategories, new Request("http://localhost/api/platform/categories")),
      call(getMembers, new Request("http://localhost/api/platform/members")),
      call(getListings, new Request("http://localhost/api/platform/listings")),
    ];
    for (const response of await Promise.all(requests)) expect(response.status).toBe(403);
  });
});

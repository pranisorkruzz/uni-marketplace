import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { DELETE as deleteCategory, GET as getCategories, PATCH as renameCategory } from "./route";
import { GET as getListings, PATCH as moderateListing } from "../listings/route";
import { closeDb, query } from "@/lib/db";
import { createCategory, createCollege, createListing, createUser, deleteByIds } from "@/test/fixtures";

const runId = randomUUID().slice(0, 8);
const context = { params: Promise.resolve({}) };
const call = (handler: unknown, request: Request) => Reflect.apply(handler as (...args: unknown[]) => unknown, undefined, [request, context]) as Promise<Response>;
const jsonRequest = (url: string, method: string, body?: unknown) => new Request(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

let collegeA: { id: string };
let collegeB: { id: string };
let adminA: { id: string };
let adminB: { id: string };
let memberA: { id: string };
let memberB: { id: string };
let categoryA: { id: string; name: string };
let categoryB: { id: string; name: string };
let unusedCategoryA: { id: string; name: string };
let globalCategory: { id: string; name: string };
let listingA: { id: string };
let listingB: { id: string };
const listingIds: string[] = [];
const categoryIds: string[] = [];
const userIds: string[] = [];

describe("College Admin moderation with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    collegeA = await createCollege({ name: `Ticket Seven A ${runId}`, slug: `ticket-seven-a-${runId}`, city: "Kathmandu" });
    collegeB = await createCollege({ name: `Ticket Seven B ${runId}`, slug: `ticket-seven-b-${runId}`, city: "Pokhara" });
    adminA = await createUser({ name: "Admin A", email: `admin-a-${runId}@example.edu.np`, role: "COLLEGE_ADMIN", collegeId: collegeA.id });
    adminB = await createUser({ name: "Admin B", email: `admin-b-${runId}@example.edu.np`, role: "COLLEGE_ADMIN", collegeId: collegeB.id });
    memberA = await createUser({ name: "Member A", email: `member-a-${runId}@example.edu.np`, role: "MEMBER", collegeId: collegeA.id });
    memberB = await createUser({ name: "Member B", email: `member-b-${runId}@example.edu.np`, role: "MEMBER", collegeId: collegeB.id });
    userIds.push(adminA.id, adminB.id, memberA.id, memberB.id);
    categoryA = await createCategory({ name: `Campus Books ${runId}`, slug: `campus-books-${runId}`, collegeId: collegeA.id });
    categoryB = await createCategory({ name: `Campus Gear ${runId}`, slug: `campus-gear-${runId}`, collegeId: collegeB.id });
    unusedCategoryA = await createCategory({ name: `Unused ${runId}`, slug: `unused-${runId}`, collegeId: collegeA.id });
    globalCategory = await createCategory({ name: `Global Default ${runId}`, slug: `global-default-${runId}`, collegeId: null });
    categoryIds.push(categoryA.id, categoryB.id, unusedCategoryA.id, globalCategory.id);
    listingA = await createListing({ title: `Active A ${runId}`, description: "An active Listing in College A.", price: 500, condition: "GOOD", status: "AVAILABLE", collegeId: collegeA.id, sellerId: memberA.id, categoryId: categoryA.id });
    listingB = await createListing({ title: `Active B ${runId}`, description: "An active Listing in College B.", price: 700, condition: "FAIR", status: "AVAILABLE", collegeId: collegeB.id, sellerId: memberB.id, categoryId: categoryB.id });
    listingIds.push(listingA.id, listingB.id);
  });

  beforeEach(() => { sessionState.current = { user: { id: adminA.id, role: "COLLEGE_ADMIN", collegeId: collegeA.id } }; });
  afterAll(async () => {
    await deleteByIds("Listing", listingIds);
    await deleteByIds("Category", categoryIds);
    await deleteByIds("User", userIds);
    await deleteByIds("College", [collegeA.id, collegeB.id]);
    await closeDb();
  });

  it("lists only custom Categories that belong to the signed-in College", async () => {
    const response = await call(getCategories, new Request("http://localhost/api/college-admin/categories"));
    expect(response.status).toBe(200);
    const payload = await response.json();
    const ids = payload.categories.map((category: { id: string }) => category.id);
    expect(ids).toContain(categoryA.id);
    expect(ids).toContain(unusedCategoryA.id);
    expect(ids).not.toContain(categoryB.id);
    expect(ids).not.toContain(globalCategory.id);
    expect(payload.categories.find((category: { id: string }) => category.id === categoryA.id).listingCount).toBe(1);
  });

  it("renames and deletes custom Categories without crossing Colleges or touching defaults", async () => {
    const renamed = await call(renameCategory, jsonRequest("http://localhost/api/college-admin/categories", "PATCH", { categoryId: categoryA.id, name: `Campus Textbooks ${runId}` }));
    expect(renamed.status).toBe(200);
    expect((await query(`SELECT "name" FROM "Category" WHERE "id" = $1`, [categoryA.id])).rows[0]).toMatchObject({ name: `Campus Textbooks ${runId}` });

    const foreignRename = await call(renameCategory, jsonRequest("http://localhost/api/college-admin/categories", "PATCH", { categoryId: categoryB.id, name: `Stolen ${runId}` }));
    expect(foreignRename.status).toBe(404);
    expect((await query(`SELECT "name" FROM "Category" WHERE "id" = $1`, [categoryB.id])).rows[0]).toMatchObject({ name: categoryB.name });

    const globalRename = await call(renameCategory, jsonRequest("http://localhost/api/college-admin/categories", "PATCH", { categoryId: globalCategory.id, name: `Local Default ${runId}` }));
    expect(globalRename.status).toBe(404);
    expect((await query(`SELECT "name" FROM "Category" WHERE "id" = $1`, [globalCategory.id])).rows[0]).toMatchObject({ name: globalCategory.name });

    const duplicateRename = await call(renameCategory, jsonRequest("http://localhost/api/college-admin/categories", "PATCH", { categoryId: unusedCategoryA.id, name: globalCategory.name }));
    expect(duplicateRename.status).toBe(409);

    const deleted = await call(deleteCategory, jsonRequest("http://localhost/api/college-admin/categories", "DELETE", { categoryId: unusedCategoryA.id }));
    expect(deleted.status).toBe(200);
    expect((await query(`SELECT "id" FROM "Category" WHERE "id" = $1`, [unusedCategoryA.id])).rowCount).toBe(0);
    categoryIds.splice(categoryIds.indexOf(unusedCategoryA.id), 1);

    const inUse = await call(deleteCategory, jsonRequest("http://localhost/api/college-admin/categories", "DELETE", { categoryId: categoryA.id }));
    expect(inUse.status).toBe(409);
    expect((await query(`SELECT "id" FROM "Category" WHERE "id" = $1`, [categoryA.id])).rowCount).toBe(1);

    const foreignDelete = await call(deleteCategory, jsonRequest("http://localhost/api/college-admin/categories", "DELETE", { categoryId: categoryB.id }));
    expect(foreignDelete.status).toBe(404);
    expect((await query(`SELECT "id" FROM "Category" WHERE "id" = $1`, [categoryB.id])).rowCount).toBe(1);
  });

  it("removes active Listings only within the College", async () => {
    const queue = await call(getListings, new Request("http://localhost/api/college-admin/listings"));
    expect(queue.status).toBe(200);
    const queuePayload = await queue.json();
    expect(queuePayload.activeListings.map((listing: { id: string }) => listing.id)).toContain(listingA.id);
    expect(queuePayload.activeListings.map((listing: { id: string }) => listing.id)).not.toContain(listingB.id);

    const removed = await call(moderateListing, jsonRequest("http://localhost/api/college-admin/listings", "PATCH", { listingId: listingA.id, action: "REMOVE", reason: "No longer relevant to campus." }));
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({ status: "REMOVED", reviewReason: "No longer relevant to campus." });
    expect((await query(`SELECT "status", "reviewReason" FROM "Listing" WHERE "id" = $1`, [listingA.id])).rows[0]).toMatchObject({ status: "REMOVED", reviewReason: "No longer relevant to campus." });

    const foreignRemoval = await call(moderateListing, jsonRequest("http://localhost/api/college-admin/listings", "PATCH", { listingId: listingB.id, action: "REMOVE" }));
    expect(foreignRemoval.status).toBe(404);
    expect((await query(`SELECT "status" FROM "Listing" WHERE "id" = $1`, [listingB.id])).rows[0]).toMatchObject({ status: "AVAILABLE" });

    const repeatedRemoval = await call(moderateListing, jsonRequest("http://localhost/api/college-admin/listings", "PATCH", { listingId: listingA.id, action: "REMOVE" }));
    expect(repeatedRemoval.status).toBe(404);
  });

  it("rejects Members and inactive College Admins from Category moderation", async () => {
    sessionState.current = { user: { id: memberA.id, role: "MEMBER", collegeId: collegeA.id } };
    expect((await call(getCategories, new Request("http://localhost/api/college-admin/categories"))).status).toBe(403);

    sessionState.current = { user: { id: adminB.id, role: "COLLEGE_ADMIN", collegeId: collegeB.id } };
    await query(`UPDATE "User" SET "status" = 'SUSPENDED' WHERE "id" = $1`, [adminB.id]);
    expect((await call(getCategories, new Request("http://localhost/api/college-admin/categories"))).status).toBe(403);
    await query(`UPDATE "User" SET "status" = 'ACTIVE' WHERE "id" = $1`, [adminB.id]);
  });
});

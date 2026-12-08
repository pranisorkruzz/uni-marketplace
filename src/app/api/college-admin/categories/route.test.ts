import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { DELETE as deleteCategory, GET as getCategories, PATCH as renameCategory } from "./route";
import { GET as getListings, PATCH as moderateListing } from "../listings/route";
import { prisma } from "@/lib/prisma";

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
const emails: string[] = [];

describe("College Admin moderation with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    collegeA = await prisma.college.create({ data: { name: `Ticket Seven A ${runId}`, slug: `ticket-seven-a-${runId}`, city: "Kathmandu", status: "ACTIVE" } });
    collegeB = await prisma.college.create({ data: { name: `Ticket Seven B ${runId}`, slug: `ticket-seven-b-${runId}`, city: "Pokhara", status: "ACTIVE" } });
    const adminEmailA = `admin-a-${runId}@example.edu.np`;
    const adminEmailB = `admin-b-${runId}@example.edu.np`;
    const memberEmailA = `member-a-${runId}@example.edu.np`;
    const memberEmailB = `member-b-${runId}@example.edu.np`;
    emails.push(adminEmailA, adminEmailB, memberEmailA, memberEmailB);
    adminA = await prisma.user.create({ data: { name: "Admin A", email: adminEmailA, passwordHash: "unused", role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: collegeA.id } });
    adminB = await prisma.user.create({ data: { name: "Admin B", email: adminEmailB, passwordHash: "unused", role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: collegeB.id } });
    memberA = await prisma.user.create({ data: { name: "Member A", email: memberEmailA, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id } });
    memberB = await prisma.user.create({ data: { name: "Member B", email: memberEmailB, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeB.id } });
    categoryA = await prisma.category.create({ data: { name: `Campus Books ${runId}`, slug: `campus-books-${runId}`, collegeId: collegeA.id } });
    categoryB = await prisma.category.create({ data: { name: `Campus Gear ${runId}`, slug: `campus-gear-${runId}`, collegeId: collegeB.id } });
    unusedCategoryA = await prisma.category.create({ data: { name: `Unused ${runId}`, slug: `unused-${runId}`, collegeId: collegeA.id } });
    globalCategory = await prisma.category.create({ data: { name: `Global Default ${runId}`, slug: `global-default-${runId}`, collegeId: null } });
    categoryIds.push(categoryA.id, categoryB.id, unusedCategoryA.id, globalCategory.id);
    listingA = await prisma.listing.create({ data: { title: `Active A ${runId}`, description: "An active Listing in College A.", price: 500, condition: "GOOD", photos: [], status: "AVAILABLE", collegeId: collegeA.id, sellerId: memberA.id, categoryId: categoryA.id } });
    listingB = await prisma.listing.create({ data: { title: `Active B ${runId}`, description: "An active Listing in College B.", price: 700, condition: "FAIR", photos: [], status: "AVAILABLE", collegeId: collegeB.id, sellerId: memberB.id, categoryId: categoryB.id } });
    listingIds.push(listingA.id, listingB.id);
  });

  beforeEach(() => { sessionState.current = { user: { id: adminA.id, role: "COLLEGE_ADMIN", collegeId: collegeA.id } }; });
  afterAll(async () => {
    await prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
    await prisma.category.deleteMany({ where: { id: { in: categoryIds } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.college.deleteMany({ where: { id: { in: [collegeA.id, collegeB.id] } } });
    await prisma.$disconnect();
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
    expect(await prisma.category.findUniqueOrThrow({ where: { id: categoryA.id } })).toMatchObject({ name: `Campus Textbooks ${runId}` });

    const foreignRename = await call(renameCategory, jsonRequest("http://localhost/api/college-admin/categories", "PATCH", { categoryId: categoryB.id, name: `Stolen ${runId}` }));
    expect(foreignRename.status).toBe(404);
    expect(await prisma.category.findUniqueOrThrow({ where: { id: categoryB.id } })).toMatchObject({ name: categoryB.name });

    const globalRename = await call(renameCategory, jsonRequest("http://localhost/api/college-admin/categories", "PATCH", { categoryId: globalCategory.id, name: `Local Default ${runId}` }));
    expect(globalRename.status).toBe(404);
    expect(await prisma.category.findUniqueOrThrow({ where: { id: globalCategory.id } })).toMatchObject({ name: globalCategory.name });

    const duplicateRename = await call(renameCategory, jsonRequest("http://localhost/api/college-admin/categories", "PATCH", { categoryId: unusedCategoryA.id, name: globalCategory.name }));
    expect(duplicateRename.status).toBe(409);

    const deleted = await call(deleteCategory, jsonRequest("http://localhost/api/college-admin/categories", "DELETE", { categoryId: unusedCategoryA.id }));
    expect(deleted.status).toBe(200);
    expect(await prisma.category.findUnique({ where: { id: unusedCategoryA.id } })).toBeNull();
    categoryIds.splice(categoryIds.indexOf(unusedCategoryA.id), 1);

    const inUse = await call(deleteCategory, jsonRequest("http://localhost/api/college-admin/categories", "DELETE", { categoryId: categoryA.id }));
    expect(inUse.status).toBe(409);
    expect(await prisma.category.findUnique({ where: { id: categoryA.id } })).not.toBeNull();

    const foreignDelete = await call(deleteCategory, jsonRequest("http://localhost/api/college-admin/categories", "DELETE", { categoryId: categoryB.id }));
    expect(foreignDelete.status).toBe(404);
    expect(await prisma.category.findUnique({ where: { id: categoryB.id } })).not.toBeNull();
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
    expect(await prisma.listing.findUniqueOrThrow({ where: { id: listingA.id } })).toMatchObject({ status: "REMOVED", reviewReason: "No longer relevant to campus." });

    const foreignRemoval = await call(moderateListing, jsonRequest("http://localhost/api/college-admin/listings", "PATCH", { listingId: listingB.id, action: "REMOVE" }));
    expect(foreignRemoval.status).toBe(404);
    expect(await prisma.listing.findUniqueOrThrow({ where: { id: listingB.id } })).toMatchObject({ status: "AVAILABLE" });

    const repeatedRemoval = await call(moderateListing, jsonRequest("http://localhost/api/college-admin/listings", "PATCH", { listingId: listingA.id, action: "REMOVE" }));
    expect(repeatedRemoval.status).toBe(404);
  });

  it("rejects Members and inactive College Admins from Category moderation", async () => {
    sessionState.current = { user: { id: memberA.id, role: "MEMBER", collegeId: collegeA.id } };
    expect((await call(getCategories, new Request("http://localhost/api/college-admin/categories"))).status).toBe(403);

    sessionState.current = { user: { id: adminB.id, role: "COLLEGE_ADMIN", collegeId: collegeB.id } };
    await prisma.user.update({ where: { id: adminB.id }, data: { status: "SUSPENDED" } });
    expect((await call(getCategories, new Request("http://localhost/api/college-admin/categories"))).status).toBe(403);
    await prisma.user.update({ where: { id: adminB.id }, data: { status: "ACTIVE" } });
  });
});

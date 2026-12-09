import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { GET } from "./route";
import { GET as getAdmins } from "../admins/route";
import { prisma } from "@/lib/prisma";

const runId = randomUUID().slice(0, 8);
const call = (handler: unknown, request: Request) => Reflect.apply(handler as (...args: unknown[]) => unknown, undefined, [request, {}]) as Promise<Response>;
const get = (request: Request) => call(GET, request);
let collegeA: { id: string };
let collegeB: { id: string };
let adminA: { id: string };
let adminB: { id: string };
let memberA: { id: string };

describe("College Admin overview API", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    collegeA = await prisma.college.create({ data: { name: `Overview A ${runId}`, slug: `overview-a-${runId}`, city: "Kathmandu", status: "ACTIVE" } });
    collegeB = await prisma.college.create({ data: { name: `Overview B ${runId}`, slug: `overview-b-${runId}`, city: "Pokhara", status: "ACTIVE" } });
    adminA = await prisma.user.create({ data: { name: "Overview Admin", email: `overview-admin-${runId}@example.edu.np`, passwordHash: "unused", role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: collegeA.id } });
    adminB = await prisma.user.create({ data: { name: "Foreign Admin", email: `overview-admin-b-${runId}@example.edu.np`, passwordHash: "unused", role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: collegeB.id } });
    memberA = await prisma.user.create({ data: { name: "Overview Member", email: `overview-member-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id } });
    const memberB = await prisma.user.create({ data: { name: "Overview Buyer", email: `overview-buyer-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id } });
    const otherMember = await prisma.user.create({ data: { name: "Foreign Member", email: `overview-foreign-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeB.id } });
    const categoryA = await prisma.category.create({ data: { name: `Overview Category ${runId}`, slug: `overview-category-${runId}`, collegeId: collegeA.id } });
    const categoryB = await prisma.category.create({ data: { name: `Foreign Category ${runId}`, slug: `foreign-category-${runId}`, collegeId: collegeB.id } });
    await prisma.user.create({ data: { name: "Pending Member", email: `overview-pending-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "PENDING", collegeId: collegeA.id } });
    const availableListing = await prisma.listing.create({ data: { title: `Overview Available ${runId}`, description: "Available overview fixture.", price: 100, condition: "GOOD", status: "AVAILABLE", collegeId: collegeA.id, sellerId: memberA.id, categoryId: categoryA.id } });
    await prisma.listing.create({ data: { title: `Overview Pending ${runId}`, description: "Pending overview fixture.", price: 100, condition: "GOOD", status: "PENDING", collegeId: collegeA.id, sellerId: memberA.id, categoryId: categoryA.id } });
    await prisma.listing.create({ data: { title: `Foreign Available ${runId}`, description: "Foreign overview fixture.", price: 100, condition: "GOOD", status: "AVAILABLE", collegeId: collegeB.id, sellerId: otherMember.id, categoryId: categoryB.id } });
    await prisma.conversation.create({ data: { listingId: availableListing.id, buyerId: memberB.id, sellerId: memberA.id, safetyStatus: "REPORTED", safetyReason: "Test report" } });
  });
  beforeEach(() => { sessionState.current = { user: { id: adminA.id, role: "COLLEGE_ADMIN", collegeId: collegeA.id } }; });
  afterAll(async () => {
    if (collegeA && collegeB) await prisma.college.deleteMany({ where: { id: { in: [collegeA.id, collegeB.id] } } });
    await prisma.$disconnect();
  });

  it("requires an active College Admin", async () => {
    sessionState.current = null;
    expect((await get(new Request("http://localhost/api/college-admin/overview"))).status).toBe(401);
    sessionState.current = { user: { id: adminA.id, role: "MEMBER", collegeId: collegeA.id } };
    expect((await get(new Request("http://localhost/api/college-admin/overview"))).status).toBe(403);
  });

  it("returns counts scoped to the admin's College", async () => {
    const response = await get(new Request("http://localhost/api/college-admin/overview"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      college: { id: collegeA.id, name: `Overview A ${runId}` },
      counts: { pendingMembers: 1, activeMembers: 2, pendingListings: 1, availableListings: 1, categories: 1, openSafetyReports: 1 },
    });
  });

  it("lists co-admins for the current College only", async () => {
    const response = await call(getAdmins, new Request("http://localhost/api/college-admin/admins"));
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.admins.map((admin: { id: string }) => admin.id)).toContain(adminA.id);
    expect(payload.admins.map((admin: { id: string }) => admin.id)).not.toContain(adminB.id);
  });
});

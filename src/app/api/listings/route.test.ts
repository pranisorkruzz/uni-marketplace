import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
const aiState = vi.hoisted(() => ({ embedding: null as number[] | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));
vi.mock("@/lib/cloudflare-ai", () => ({ createListingEmbedding: async () => aiState.embedding }));

import { GET as browse } from "./route";
import { GET as detail } from "./[id]/route";
import { prisma } from "@/lib/prisma";
import { saveListingEmbedding } from "@/lib/listing-embeddings";

const runId = randomUUID().slice(0, 8);
let collegeA: { id: string };
let collegeB: { id: string };
let memberA: { id: string };
let matchingListing: { id: string };
let foreignListing: { id: string };
let bookCategory: { id: string; name: string };
const listingIds: string[] = [];
const collegeIds: string[] = [];
const getBrowse = (request: Request) => browse(request as never, {} as never) as Promise<Response>;
const getDetail = (request: Request, id: string) => detail(request as never, { params: Promise.resolve({ id }) }) as Promise<Response>;

async function createListing(input: {
  collegeId: string;
  sellerId: string;
  categoryId: string;
  title: string;
  price: number;
  condition?: "NEW" | "LIKE_NEW" | "GOOD" | "FAIR";
  status?: "PENDING" | "AVAILABLE";
}) {
  const listing = await prisma.listing.create({ data: {
    collegeId: input.collegeId,
    sellerId: input.sellerId,
    categoryId: input.categoryId,
    title: input.title,
    description: `${input.title} in good shape`,
    price: input.price,
    condition: input.condition ?? "GOOD",
    status: input.status ?? "AVAILABLE",
    photos: ["/images/bodo-language-textbooks.jpg"],
    meetupSpot: "Library entrance",
  } });
  listingIds.push(listing.id);
  return listing;
}

describe("Member listing APIs with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    for (const [slug, name] of [[`a-${runId}`, "North College"], [`b-${runId}`, "South College"]] as const) {
      const college = await prisma.college.create({ data: { name, slug, city: "Kathmandu", status: "ACTIVE" } });
      collegeIds.push(college.id);
      if (slug.startsWith("a-")) collegeA = college; else collegeB = college;
    }
    memberA = await prisma.user.create({ data: { name: "Asha Seller", email: `seller-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id, departmentBatch: "Computing / 2026" } });
    const memberB = await prisma.user.create({ data: { name: "Bikash Seller", email: `seller-b-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeB.id } });
    bookCategory = await prisma.category.create({ data: { name: `Books ${runId}`, slug: `books-${runId}`, collegeId: collegeA.id } });
    const electronics = await prisma.category.create({ data: { name: `Electronics ${runId}`, slug: `electronics-${runId}`, collegeId: collegeA.id } });
    matchingListing = await createListing({ collegeId: collegeA.id, sellerId: memberA.id, categoryId: bookCategory.id, title: `Physics textbook ${runId}`, price: 1200 });
    await createListing({ collegeId: collegeA.id, sellerId: memberA.id, categoryId: electronics.id, title: `Physics calculator ${runId}`, price: 900 });
    await createListing({ collegeId: collegeA.id, sellerId: memberA.id, categoryId: bookCategory.id, title: `Physics reference ${runId}`, price: 2500 });
    await createListing({ collegeId: collegeA.id, sellerId: memberA.id, categoryId: bookCategory.id, title: `Pending physics book ${runId}`, price: 1000, status: "PENDING" });
    foreignListing = await createListing({ collegeId: collegeB.id, sellerId: memberB.id, categoryId: (await prisma.category.create({ data: { name: `Books B ${runId}`, slug: `books-b-${runId}`, collegeId: collegeB.id } })).id, title: `Physics textbook foreign ${runId}`, price: 1000 });
  });

  beforeEach(() => { sessionState.current = { user: { id: memberA.id, role: "MEMBER", collegeId: collegeA.id } }; aiState.embedding = null; });
  afterAll(async () => {
    await prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
    await prisma.user.deleteMany({ where: { collegeId: { in: collegeIds } } });
    await prisma.category.deleteMany({ where: { collegeId: { in: collegeIds } } });
    await prisma.college.deleteMany({ where: { id: { in: collegeIds } } });
    await prisma.$disconnect();
  });

  it("requires an approved Member session", async () => {
    sessionState.current = null;
    expect((await getBrowse(new Request("http://localhost/api/listings"))).status).toBe(401);
  });

  it("rejects non-Member sessions", async () => {
    sessionState.current = { user: { id: memberA.id, role: "COLLEGE_ADMIN", collegeId: collegeA.id } };
    expect((await getBrowse(new Request("http://localhost/api/listings"))).status).toBe(403);
  });

  it("shows college Categories in filters only after an Available Listing is approved", async () => {
    const pendingOnly = await prisma.category.create({ data: { name: `Pending ${runId}`, slug: `pending-${runId}`, collegeId: collegeA.id } });
    const rejectedOnly = await prisma.category.create({ data: { name: `Rejected ${runId}`, slug: `rejected-${runId}`, collegeId: collegeA.id } });
    const approvedLater = await prisma.category.create({ data: { name: `Approved ${runId}`, slug: `approved-${runId}`, collegeId: collegeA.id } });
    await createListing({ collegeId: collegeA.id, sellerId: memberA.id, categoryId: pendingOnly.id, title: `Pending category listing ${runId}`, price: 100, status: "PENDING" });
    const rejected = await prisma.listing.create({ data: {
      collegeId: collegeA.id, sellerId: memberA.id, categoryId: rejectedOnly.id,
      title: `Rejected category listing ${runId}`, description: "Rejected test Listing", price: 100,
      condition: "GOOD", status: "REJECTED", photos: [],
    } });
    listingIds.push(rejected.id);

    const beforeApproval = await (await getBrowse(new Request("http://localhost/api/listings"))).json();
    const beforeIds = beforeApproval.categories.map((item: { id: string }) => item.id);
    expect(beforeIds).not.toContain(pendingOnly.id);
    expect(beforeIds).not.toContain(rejectedOnly.id);
    expect(beforeIds).not.toContain(approvedLater.id);

    await createListing({ collegeId: collegeA.id, sellerId: memberA.id, categoryId: approvedLater.id, title: `Approved category listing ${runId}`, price: 100 });
    const afterApproval = await (await getBrowse(new Request("http://localhost/api/listings"))).json();
    expect(afterApproval.categories.map((item: { id: string }) => item.id)).toContain(approvedLater.id);
  });

  it("returns only this College's Available Listings matching every filter", async () => {
    const url = new URL("http://localhost/api/listings");
    url.searchParams.set("q", "Physics");
    url.searchParams.set("category", bookCategory.id);
    url.searchParams.set("condition", "GOOD");
    url.searchParams.set("minPrice", "1000");
    url.searchParams.set("maxPrice", "1500");
    const response = await getBrowse(new Request(url));
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.listings.map((listing: { id: string }) => listing.id)).toEqual([matchingListing.id]);
    expect(payload.categories.map((category: { id: string }) => category.id)).toContain(bookCategory.id);
  });

  it("does not show or fetch another College's Listing", async () => {
    const response = await getBrowse(new Request("http://localhost/api/listings"));
    expect((await response.json()).listings.map((listing: { id: string }) => listing.id)).not.toContain(foreignListing.id);
    const foreignDetail = await getDetail(new Request(`http://localhost/api/listings/${foreignListing.id}`), foreignListing.id);
    expect(foreignDetail.status).toBe(404);
  });

  it("returns detail fields for a Listing in the Member's College", async () => {
    const response = await getDetail(new Request(`http://localhost/api/listings/${matchingListing.id}`), matchingListing.id);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ listing: {
      id: matchingListing.id,
      photos: ["/images/bodo-language-textbooks.jpg"],
      price: 1200,
      meetupSpot: "Library entrance",
      member: { name: "Asha Seller", departmentBatch: "Computing / 2026" },
      category: { name: bookCategory.name },
    } });
    const related = (await (await getDetail(new Request(`http://localhost/api/listings/${matchingListing.id}`), matchingListing.id)).json()).relatedListings;
    expect(related.length).toBeGreaterThan(0);
    expect(related.map((item: { id: string }) => item.id)).not.toContain(foreignListing.id);
  });

  it("marks Listings saved only for the Member who saved them", async () => {
    const otherViewer = await prisma.user.create({ data: { name: "Other Viewer", email: `viewer-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: collegeA.id } });
    try {
      await prisma.savedListing.create({ data: { memberId: memberA.id, listingId: matchingListing.id } });
      const browsePayload = await (await getBrowse(new Request("http://localhost/api/listings"))).json();
      expect(browsePayload.listings.find((item: { id: string }) => item.id === matchingListing.id)?.isSaved).toBe(true);
      const detailPayload = await (await getDetail(new Request(`http://localhost/api/listings/${matchingListing.id}`), matchingListing.id)).json();
      expect(detailPayload.listing.isSaved).toBe(true);

      sessionState.current = { user: { id: otherViewer.id, role: "MEMBER", collegeId: collegeA.id } };
      const otherBrowsePayload = await (await getBrowse(new Request("http://localhost/api/listings"))).json();
      expect(otherBrowsePayload.listings.find((item: { id: string }) => item.id === matchingListing.id)?.isSaved).toBe(false);
      const otherDetailPayload = await (await getDetail(new Request(`http://localhost/api/listings/${matchingListing.id}`), matchingListing.id)).json();
      expect(otherDetailPayload.listing.isSaved).toBe(false);
    } finally {
      await prisma.savedListing.deleteMany({ where: { memberId: memberA.id, listingId: matchingListing.id } });
      await prisma.user.delete({ where: { id: otherViewer.id } });
    }
  });

  it("ranks semantic results inside the active College", async () => {
    const vector = Array(1024).fill(0);
    vector[0] = 1;
    aiState.embedding = vector;
    await saveListingEmbedding(matchingListing.id, vector);
    try {
      const url = new URL("http://localhost/api/listings");
      url.searchParams.set("q", "something described in another way");
      const payload = await (await getBrowse(new Request(url))).json();
      expect(payload.listings.map((item: { id: string }) => item.id)).toContain(matchingListing.id);
      expect(payload.listings.map((item: { id: string }) => item.id)).not.toContain(foreignListing.id);
    } finally {
      await prisma.$executeRaw`UPDATE "Listing" SET "embedding" = NULL WHERE "id" = ${matchingListing.id}`;
    }
  });
});

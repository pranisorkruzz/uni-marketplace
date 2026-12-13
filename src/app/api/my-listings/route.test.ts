import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));

import { GET as getMyListings, POST as createListing } from "./route";
import { GET as adminQueue, PATCH as reviewListing } from "@/app/api/college-admin/listings/route";
import { PATCH as updateListing } from "@/app/api/listings/[id]/route";
import { GET as browse } from "@/app/api/listings/route";
import { prisma } from "@/lib/prisma";
import { removeListingPhotos } from "@/lib/listing-upload";
import { GET as getUploadedImage } from "@/app/api/uploads/[id]/route";

const callHandler = (handler: unknown, request: Request) => Reflect.apply(handler as (...args: unknown[]) => unknown, undefined, [request]) as Promise<Response>;
const patchListing = (request: Request, id: string) => updateListing(request as never, { params: Promise.resolve({ id }) } as never) as Promise<Response>;
const runId = randomUUID().slice(0, 8);
let college: { id: string };
let otherCollege: { id: string };
let member: { id: string };
let admin: { id: string };
let otherMember: { id: string };
let category: { id: string };
let otherCategory: { id: string };
let otherCollegeListing: { id: string };
const listingIds: string[] = [];
const uploadedPhotos: string[] = [];

function listingForm(categoryChoice = "existing") {
  const form = new FormData();
  form.set("title", `Lamp ${runId}`); form.set("description", "A useful study lamp in great condition."); form.set("price", "900"); form.set("condition", "GOOD");
  if (categoryChoice === "existing") form.set("categoryId", category.id); else form.set("categoryName", `Custom ${runId}`);
  form.set("photos", new File([Buffer.from([0xff, 0xd8, 0xff, 0x00])], "lamp.jpg", { type: "image/jpeg" }));
  return form;
}

describe("listing submission, moderation, and Member lifecycle", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    college = await prisma.college.create({ data: { name: `Ticket Five ${runId}`, slug: `ticket-five-${runId}`, city: "Kathmandu", status: "ACTIVE" } });
    otherCollege = await prisma.college.create({ data: { name: `Other College ${runId}`, slug: `other-college-${runId}`, city: "Pokhara", status: "ACTIVE" } });
    member = await prisma.user.create({ data: { name: "Listing Member", email: `member-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: college.id } });
    admin = await prisma.user.create({ data: { name: "Listing Admin", email: `admin-${runId}@example.edu.np`, passwordHash: "unused", role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: college.id } });
    otherMember = await prisma.user.create({ data: { name: "Other Member", email: `other-member-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId: otherCollege.id } });
    category = await prisma.category.create({ data: { name: `Books ${runId}`, slug: `books-${runId}`, collegeId: college.id } });
    otherCategory = await prisma.category.create({ data: { name: `Other Books ${runId}`, slug: `other-books-${runId}`, collegeId: otherCollege.id } });
    otherCollegeListing = await prisma.listing.create({ data: { title: `Other Listing ${runId}`, description: "A listing in another College.", price: 50, condition: "GOOD", photos: [], status: "PENDING", collegeId: otherCollege.id, sellerId: otherMember.id, categoryId: otherCategory.id } });
  });
  beforeEach(() => { sessionState.current = { user: { id: member.id, role: "MEMBER", collegeId: college.id } }; });
  afterAll(async () => {
    await removeListingPhotos(uploadedPhotos);
    await prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
    if (otherCollegeListing) await prisma.listing.delete({ where: { id: otherCollegeListing.id } });
    await prisma.user.deleteMany({ where: { id: { in: [member.id, admin.id, otherMember.id] } } });
    await prisma.category.deleteMany({ where: { collegeId: college.id } });
    await prisma.category.deleteMany({ where: { collegeId: otherCollege.id } });
    await prisma.college.delete({ where: { id: college.id } });
    await prisma.college.delete({ where: { id: otherCollege.id } });
    await prisma.$disconnect();
  });

  it("persists uploaded photos in PostgreSQL and keeps a new Category hidden until approval", async () => {
    const response = await callHandler(createListing, new Request("http://localhost/api/my-listings", { method: "POST", body: listingForm("new") }));
    expect(response.status).toBe(201);
    const { listing } = await response.json(); listingIds.push(listing.id);
    uploadedPhotos.push(...listing.photos);
    expect(listing.status).toBe("PENDING");
    expect(listing.photos).toHaveLength(1);
    expect(listing.photos[0]).toMatch(/^\/api\/uploads\/[a-z0-9]+$/);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({ photos: listing.photos });
    const imageId = listing.photos[0].split("/").at(-1)!;
    const image = await getUploadedImage(new Request(`http://localhost${listing.photos[0]}`), { params: Promise.resolve({ id: imageId }) });
    expect(image.status).toBe(200);
    expect(image.headers.get("Content-Type")).toBe("image/jpeg");
    expect(Buffer.from(await image.arrayBuffer())).toEqual(Buffer.from([0xff, 0xd8, 0xff, 0x00]));
    let feed = await (await callHandler(browse, new Request("http://localhost/api/listings"))).json();
    expect(feed.listings.map((entry: { id: string }) => entry.id)).not.toContain(listing.id);
    expect(feed.categories.map((entry: { name: string }) => entry.name)).not.toContain(`Custom ${runId}`);
    sessionState.current = { user: { id: admin.id, role: "COLLEGE_ADMIN", collegeId: college.id } };
    const result = await callHandler(reviewListing, new Request("http://localhost/api/college-admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: listing.id, action: "APPROVE" }) }));
    expect(result.status).toBe(200);
    sessionState.current = { user: { id: member.id, role: "MEMBER", collegeId: college.id } };
    feed = await (await callHandler(browse, new Request("http://localhost/api/listings"))).json();
    expect(feed.categories.map((entry: { name: string }) => entry.name)).toContain(`Custom ${runId}`);
  });

  it("blocks a Member whose account or College is no longer active", async () => {
    await prisma.user.update({ where: { id: member.id }, data: { status: "SUSPENDED" } });
    const response = await callHandler(createListing, new Request("http://localhost/api/my-listings", { method: "POST", body: new FormData() }));
    expect(response.status).toBe(403);
    await prisma.user.update({ where: { id: member.id }, data: { status: "ACTIVE" } });
  });

  it("keeps Listings and moderation queues isolated between Colleges", async () => {
    sessionState.current = { user: { id: member.id, role: "MEMBER", collegeId: college.id } };
    const memberListings = await (await callHandler(getMyListings, new Request("http://localhost/api/my-listings"))).json();
    expect(memberListings.listings.some((listing: { id: string }) => listing.id === otherCollegeListing.id)).toBe(false);
    expect(memberListings.categories.some((entry: { id: string }) => entry.id === otherCategory.id)).toBe(false);
    const foreignUpdate = await patchListing(new Request(`http://localhost/api/listings/${otherCollegeListing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "AVAILABLE" }) }), otherCollegeListing.id);
    expect(foreignUpdate.status).toBe(404);

    sessionState.current = { user: { id: admin.id, role: "COLLEGE_ADMIN", collegeId: college.id } };
    const queue = await (await callHandler(adminQueue, new Request("http://localhost/api/college-admin/listings"))).json();
    expect(queue.listings.some((listing: { id: string }) => listing.id === otherCollegeListing.id)).toBe(false);
    const foreignReview = await callHandler(reviewListing, new Request("http://localhost/api/college-admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: otherCollegeListing.id, action: "APPROVE" }) }));
    expect(foreignReview.status).toBe(404);
  });

  it("rejects Members from the admin moderation queue", async () => {
    const response = await callHandler(adminQueue, new Request("http://localhost/api/college-admin/listings"));
    expect(response.status).toBe(403);
  });

  it("lets the College Admin reject with a reason and the owner edit and resubmit", async () => {
    const created = await callHandler(createListing, new Request("http://localhost/api/my-listings", { method: "POST", body: listingForm() }));
    const { listing } = await created.json(); listingIds.push(listing.id);
    uploadedPhotos.push(...listing.photos);
    sessionState.current = { user: { id: admin.id, role: "COLLEGE_ADMIN", collegeId: college.id } };
    expect((await callHandler(adminQueue, new Request("http://localhost/api/college-admin/listings"))).status).toBe(200);
    const rejected = await callHandler(reviewListing, new Request("http://localhost/api/college-admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: listing.id, action: "REJECT", reason: "Add a clearer description." }) }));
    expect(rejected.status).toBe(200);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({ status: "REJECTED", reviewReason: "Add a clearer description." });
    sessionState.current = { user: { id: member.id, role: "MEMBER", collegeId: college.id } };
    const edit = listingForm(); edit.set("title", `Lamp updated ${runId}`);
    const resubmitted = await patchListing(new Request(`http://localhost/api/listings/${listing.id}`, { method: "PATCH", body: edit }), listing.id);
    expect(resubmitted.status).toBe(200);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({ status: "PENDING", reviewReason: null, title: `Lamp updated ${runId}` });
  });

  it("allows a Member to move approved Listings through the sale statuses", async () => {
    const listing = await prisma.listing.create({ data: { title: `Status ${runId}`, description: "Lifecycle test listing.", price: 50, condition: "GOOD", photos: [], status: "AVAILABLE", collegeId: college.id, sellerId: member.id, categoryId: category.id } });
    listingIds.push(listing.id);
    const update = async (status: string) => {
      const request = new Request(`http://localhost/api/listings/${listing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      return patchListing(request, listing.id);
    };
    expect((await update("RESERVED")).status).toBe(200);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({ status: "RESERVED" });
    expect((await update("SOLD")).status).toBe(200);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({ status: "SOLD" });
    expect((await update("AVAILABLE")).status).toBe(200);
    expect((await update("REMOVED")).status).toBe(200);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({ status: "REMOVED" });
    expect((await update("AVAILABLE")).status).toBe(400);
  });
});

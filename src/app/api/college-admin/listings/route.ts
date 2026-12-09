import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { prisma } from "@/lib/prisma";
import { removeListingPhotos } from "@/lib/listing-upload";
import { createListingEmbedding } from "@/lib/cloudflare-ai";
import { saveListingEmbedding } from "@/lib/listing-embeddings";

const activeStatuses = [ListingStatus.AVAILABLE, ListingStatus.RESERVED];

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const [listings, activeListings] = await Promise.all([
    prisma.listing.findMany({ where: { collegeId: session!.user.collegeId!, status: ListingStatus.PENDING }, orderBy: { createdAt: "asc" }, include: { category: { select: { name: true } }, seller: { select: { name: true, email: true } } } }),
    prisma.listing.findMany({ where: { collegeId: session!.user.collegeId!, status: { in: activeStatuses } }, orderBy: { createdAt: "desc" }, include: { category: { select: { name: true } }, seller: { select: { name: true, email: true } } } }),
  ]);
  const withMember = <T extends { seller: { name: string; email: string } }>({ seller: member, ...listing }: T) => ({ ...listing, member });
  return Response.json({ listings: listings.map(withMember), activeListings: activeListings.map(withMember) });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !("action" in body) || (body.action !== "APPROVE" && body.action !== "REJECT" && body.action !== "REMOVE")) return Response.json({ error: "Choose a Listing and an action." }, { status: 400 });
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (body.action === "REMOVE") {
    const listing = await prisma.listing.findFirst({ where: { id: body.listingId, collegeId: session!.user.collegeId!, status: { in: activeStatuses } }, select: { photos: true } });
    if (!listing) return Response.json({ error: "Active Listing not found." }, { status: 404 });
    const removed = await prisma.listing.updateMany({ where: { id: body.listingId, collegeId: session!.user.collegeId!, status: { in: activeStatuses } }, data: { status: ListingStatus.REMOVED, reviewReason: reason || null } });
    if (!removed.count) return Response.json({ error: "Active Listing not found." }, { status: 404 });
    await removeListingPhotos(listing.photos);
    return Response.json({ status: ListingStatus.REMOVED, reviewReason: reason || null });
  }
  const status = body.action === "APPROVE" ? ListingStatus.AVAILABLE : ListingStatus.REJECTED;
  let approvedListing: { id: string; title: string; description: string; category: { name: string } } | null = null;
  if (body.action === "APPROVE") {
    approvedListing = await prisma.listing.findFirst({ where: { id: body.listingId, collegeId: session!.user.collegeId!, status: ListingStatus.PENDING }, select: { id: true, title: true, description: true, category: { select: { name: true } } } });
    if (!approvedListing) return Response.json({ error: "Pending Listing not found." }, { status: 404 });
  }
  const result = await prisma.listing.updateMany({ where: { id: body.listingId, collegeId: session!.user.collegeId!, status: ListingStatus.PENDING }, data: { status, reviewReason: status === ListingStatus.REJECTED ? reason : null } });
  if (!result.count) return Response.json({ error: "Pending Listing not found." }, { status: 404 });
  if (approvedListing) {
    const embedding = await createListingEmbedding(`${approvedListing.title}\n${approvedListing.category.name}\n${approvedListing.description}`);
    if (embedding) await saveListingEmbedding(approvedListing.id, embedding).catch((error) => console.error("Could not save approved Listing embedding.", error));
  }
  return Response.json({ status, reviewReason: status === ListingStatus.REJECTED ? reason : null });
});

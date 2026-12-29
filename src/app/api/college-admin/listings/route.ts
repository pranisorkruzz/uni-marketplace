import { auth } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/member-access";
import { removeListingPhotos } from "@/lib/listing-upload";
import { createListingEmbedding } from "@/lib/cloudflare-ai";
import { findListingForAdminReview, listCollegeAdminListings, listingEmbeddingText, saveListingEmbedding, updateListingForAdmin } from "@/lib/db/queries/listings";
import type { ListingStatus } from "@/types/db";

const activeStatuses: ListingStatus[] = ["AVAILABLE", "RESERVED"];

type ListingWithSeller = Awaited<ReturnType<typeof listCollegeAdminListings>>[number];

const withMember = ({ seller, ...listing }: ListingWithSeller) => ({ ...listing, member: seller });

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const [listings, activeListings] = await Promise.all([
    listCollegeAdminListings(session!.user.collegeId!, ["PENDING"], "asc"),
    listCollegeAdminListings(session!.user.collegeId!, activeStatuses, "desc"),
  ]);
  return Response.json({ listings: listings.map(withMember), activeListings: activeListings.map(withMember) });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session, { force: true })) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !("action" in body) || (body.action !== "APPROVE" && body.action !== "REJECT" && body.action !== "REMOVE")) return Response.json({ error: "Choose a Listing and an action." }, { status: 400 });
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  const collegeId = session!.user.collegeId!;
  if (body.action === "REMOVE") {
    const listing = await findListingForAdminReview(body.listingId, collegeId);
    if (!listing || !activeStatuses.includes(listing.status)) return Response.json({ error: "Active Listing not found." }, { status: 404 });
    const removed = await updateListingForAdmin({ id: body.listingId, collegeId, fromStatuses: activeStatuses, status: "REMOVED", reviewReason: reason || null });
    if (!removed) return Response.json({ error: "Active Listing not found." }, { status: 404 });
    await removeListingPhotos(listing.photos ?? []);
    return Response.json({ status: "REMOVED", reviewReason: reason || null });
  }
  const status: ListingStatus = body.action === "APPROVE" ? "AVAILABLE" : "REJECTED";
  let approvedListing: { id: string; title: string; description: string; categoryName: string } | null = null;
  if (body.action === "APPROVE") {
    const listing = await findListingForAdminReview(body.listingId, collegeId);
    if (!listing || listing.status !== "PENDING") return Response.json({ error: "Pending Listing not found." }, { status: 404 });
    approvedListing = listing;
  }
  const result = await updateListingForAdmin({
    id: body.listingId,
    collegeId,
    fromStatuses: ["PENDING"],
    status,
    reviewReason: status === "REJECTED" ? reason : null,
  });
  if (!result) return Response.json({ error: "Pending Listing not found." }, { status: 404 });
  if (approvedListing) {
    const embedding = await createListingEmbedding(listingEmbeddingText(approvedListing.title, approvedListing.categoryName, approvedListing.description));
    if (embedding) await saveListingEmbedding(approvedListing.id, embedding).catch((error) => console.error("Could not save approved Listing embedding.", error));
  }
  return Response.json({ status, reviewReason: status === "REJECTED" ? reason : null });
});

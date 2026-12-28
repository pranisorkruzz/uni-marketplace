import { auth } from "@/auth";
import { removeListingPhotos } from "@/lib/listing-upload";
import { findPlatformListingForModeration, listPlatformListings, updatePlatformListingStatus } from "@/lib/db/queries/admin";
import type { ListingStatus } from "@/types/db";

const suspendableStatuses: ListingStatus[] = ["PENDING", "AVAILABLE", "RESERVED"];
const removableStatuses: ListingStatus[] = ["PENDING", "AVAILABLE", "RESERVED", "SOLD", "REJECTED", "SUSPENDED"];

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const listings = await listPlatformListings();
  return Response.json({ listings: listings.map(({ seller, ...listing }) => ({ ...listing, member: seller })) });
});

export const PATCH = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Choose a Listing and an action." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !("action" in body) || (body.action !== "SUSPEND" && body.action !== "REMOVE")) {
    return Response.json({ error: "Choose a Listing and an action." }, { status: 400 });
  }
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (body.action === "REMOVE") {
    const listing = await findPlatformListingForModeration(body.listingId);
    if (!listing || listing.status === "REMOVED") return Response.json({ error: "Listing not found or already removed." }, { status: 404 });
    const removed = await updatePlatformListingStatus({ id: body.listingId, fromStatuses: removableStatuses, status: "REMOVED", reviewReason: reason || null });
    if (!removed) return Response.json({ error: "Listing not found or already removed." }, { status: 404 });
    await removeListingPhotos(listing.photos ?? []);
    return Response.json({ status: "REMOVED", reviewReason: reason || null });
  }
  const reviewReason = reason || "Suspended by platform moderation.";
  const suspended = await updatePlatformListingStatus({ id: body.listingId, fromStatuses: suspendableStatuses, status: "SUSPENDED", reviewReason });
  if (!suspended) return Response.json({ error: "Listing not found or its status has changed." }, { status: 404 });
  return Response.json({ status: "SUSPENDED", reviewReason });
});

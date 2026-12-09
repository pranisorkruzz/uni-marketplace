import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { removeListingPhotos } from "@/lib/listing-upload";

const suspendableStatuses = [ListingStatus.PENDING, ListingStatus.AVAILABLE, ListingStatus.RESERVED];

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const listings = await prisma.listing.findMany({
    where: { status: { not: ListingStatus.REMOVED } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, title: true, description: true, price: true, condition: true, status: true, reviewReason: true,
      meetupSpot: true, photos: true, createdAt: true,
      college: { select: { id: true, name: true, slug: true, status: true } },
      seller: { select: { id: true, name: true, email: true, status: true } },
      category: { select: { id: true, name: true } },
    },
  });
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
    const listing = await prisma.listing.findFirst({ where: { id: body.listingId, status: { not: ListingStatus.REMOVED } }, select: { photos: true } });
    if (!listing) return Response.json({ error: "Listing not found or already removed." }, { status: 404 });
    const removed = await prisma.listing.updateMany({
      where: { id: body.listingId, status: { not: ListingStatus.REMOVED } },
      data: { status: ListingStatus.REMOVED, reviewReason: reason || null },
    });
    if (!removed.count) return Response.json({ error: "Listing not found or already removed." }, { status: 404 });
    await removeListingPhotos(listing.photos);
    return Response.json({ status: ListingStatus.REMOVED, reviewReason: reason || null });
  }
  const suspended = await prisma.listing.updateMany({
    where: { id: body.listingId, status: { in: suspendableStatuses } },
    data: { status: ListingStatus.SUSPENDED, reviewReason: reason || "Suspended by platform moderation." },
  });
  if (!suspended.count) return Response.json({ error: "Listing not found or its status has changed." }, { status: 404 });
  return Response.json({ status: ListingStatus.SUSPENDED, reviewReason: reason || "Suspended by platform moderation." });
});

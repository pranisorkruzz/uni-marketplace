import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { requireActiveMember } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to view Saved Listings.");
  if (member instanceof Response) return member;

  const savedListings = await prisma.savedListing.findMany({
    where: { memberId: member.id, listing: { collegeId: member.collegeId } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      createdAt: true,
      listing: {
        select: {
          id: true, title: true, price: true, condition: true, status: true, photos: true,
          category: { select: { id: true, name: true } },
          seller: { select: { name: true } },
        },
      },
    },
  });

  return Response.json({ savedListings: savedListings.map(({ createdAt, listing }) => ({ ...listing, member: listing.seller, savedAt: createdAt })) });
});

export const POST = auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to save Listings.");
  if (member instanceof Response) return member;

  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Listing to save." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !body.listingId.trim()) {
    return Response.json({ error: "Enter a Listing to save." }, { status: 400 });
  }

  const listing = await prisma.listing.findFirst({
    where: {
      id: body.listingId,
      collegeId: member.collegeId,
      status: { in: [ListingStatus.AVAILABLE, ListingStatus.RESERVED] },
      seller: { role: "MEMBER", status: "ACTIVE", collegeId: member.collegeId },
    },
    select: { id: true },
  });
  if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });

  await prisma.savedListing.upsert({
    where: { memberId_listingId: { memberId: member.id, listingId: listing.id } },
    create: { memberId: member.id, listingId: listing.id },
    update: {},
  });
  return Response.json({ saved: true });
});

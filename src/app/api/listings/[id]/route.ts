import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/member-access";

export const GET = auth(async (request, context: RouteContext<"/api/listings/[id]">) => {
  const member = requireMember(request.auth?.user, "Sign in to view this Listing.");
  if (member instanceof Response) return member;

  const { id } = await context.params;
  const listing = await prisma.listing.findFirst({
    where: { id, collegeId: member.collegeId, status: ListingStatus.AVAILABLE },
    select: {
      id: true, title: true, description: true, price: true, condition: true, photos: true, meetupSpot: true,
      category: { select: { id: true, name: true } },
      seller: { select: { name: true, departmentBatch: true } },
    },
  });
  if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
  const { seller, ...listingDetails } = listing;
  return Response.json({ listing: { ...listingDetails, member: seller } });
});

import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request, context: RouteContext<"/api/listings/[id]">) => {
  const member = request.auth?.user;
  if (!member) return Response.json({ error: "Sign in to view this Listing." }, { status: 401 });
  if (member.role !== "MEMBER" || !member.collegeId) return Response.json({ error: "Member access is required." }, { status: 403 });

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
  return Response.json({ listing });
});

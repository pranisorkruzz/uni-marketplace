import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";

export const DELETE = auth(async (request, context: RouteContext<"/api/saved-listings/[listingId]">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to remove Saved Listings.");
  if (member instanceof Response) return member;
  const { listingId } = await context.params;
  await prisma.savedListing.deleteMany({ where: { memberId: member.id, listingId } });
  return Response.json({ saved: false });
});

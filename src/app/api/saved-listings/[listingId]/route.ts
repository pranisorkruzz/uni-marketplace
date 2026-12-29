import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { deleteSavedListing } from "@/lib/db/queries/saved-listings";

export const DELETE = auth(async (request, context: RouteContext<"/api/saved-listings/[listingId]">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to remove Saved Listings.", { force: true });
  if (member instanceof Response) return member;
  const { listingId } = await context.params;
  await deleteSavedListing(member.id, listingId);
  return Response.json({ saved: false });
});

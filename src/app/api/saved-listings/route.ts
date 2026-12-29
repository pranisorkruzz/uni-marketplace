import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { findSavableListing, listSavedListings, saveListing } from "@/lib/db/queries/saved-listings";

export const GET = auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to view Saved Listings.");
  if (member instanceof Response) return member;

  const savedListings = await listSavedListings(member.id, member.collegeId);
  return Response.json({ savedListings });
});

export const POST = auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to save Listings.", { force: true });
  if (member instanceof Response) return member;

  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Listing to save." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !body.listingId.trim()) {
    return Response.json({ error: "Enter a Listing to save." }, { status: 400 });
  }

  const listing = await findSavableListing(body.listingId, member.collegeId);
  if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });

  await saveListing(member.id, listing.id);
  return Response.json({ saved: true });
});

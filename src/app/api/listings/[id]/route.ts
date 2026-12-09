import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { removeListingPhotos, saveListingPhotos } from "@/lib/listing-upload";
import { parseListingFormData, resolveCategory } from "@/lib/listing-form";
import { Prisma } from "@/generated/prisma/client";

export const GET = auth(async (request, context: RouteContext<"/api/listings/[id]">) => {
  const member = requireMember(request.auth?.user, "Sign in to view this Listing.");
  if (member instanceof Response) return member;

  const { id } = await context.params;
  const listing = await prisma.listing.findFirst({
    where: { id, collegeId: member.collegeId, status: { in: [ListingStatus.AVAILABLE, ListingStatus.RESERVED] }, seller: { status: "ACTIVE" } },
    select: {
      id: true, title: true, description: true, price: true, condition: true, photos: true, meetupSpot: true,
      category: { select: { id: true, name: true } },
      seller: { select: { id: true, name: true, departmentBatch: true } },
    },
  });
  if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
  const savedListing = await prisma.savedListing.findUnique({ where: { memberId_listingId: { memberId: member.id, listingId: listing.id } }, select: { id: true } });
  const vectorRows = await prisma.$queryRaw<Array<{ embedding: string | null }>>(Prisma.sql`SELECT "embedding"::text AS embedding FROM "Listing" WHERE "id" = ${id}`);
  let relatedListings: Array<{ id: string; title: string; price: number; condition: string; photos: string[]; category: { id: string; name: string }; member: { name: string } }> = [];
  if (vectorRows[0]?.embedding) {
    const similar = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT l."id" FROM "Listing" l JOIN "User" s ON s."id" = l."sellerId"
      WHERE l."collegeId" = ${member.collegeId} AND l."status" = 'AVAILABLE' AND s."status" = 'ACTIVE'
        AND l."id" <> ${id} AND l."embedding" IS NOT NULL
        AND (1 - (l."embedding" <=> ${vectorRows[0].embedding}::vector)) >= 0.28
      ORDER BY l."embedding" <=> ${vectorRows[0].embedding}::vector LIMIT 4`);
    if (similar.length) relatedListings = await prisma.listing.findMany({ where: { id: { in: similar.map(({ id: similarId }) => similarId) }, collegeId: member.collegeId, status: ListingStatus.AVAILABLE, seller: { status: "ACTIVE", collegeId: member.collegeId } }, select: { id: true, title: true, price: true, condition: true, photos: true, category: { select: { id: true, name: true } }, seller: { select: { name: true } } } }).then((items) => {
      const byId = new Map(items.map((item) => [item.id, item]));
      return similar.flatMap(({ id: similarId }) => { const item = byId.get(similarId); return item ? [{ ...(({ seller: memberDetails, ...rest }) => ({ ...rest, member: memberDetails }))(item) }] : []; });
    });
  }
  if (!relatedListings.length) {
    const fallback = await prisma.listing.findMany({ where: { collegeId: member.collegeId, status: ListingStatus.AVAILABLE, seller: { status: "ACTIVE" }, categoryId: listing.category.id, id: { not: id } }, orderBy: { createdAt: "desc" }, take: 4, select: { id: true, title: true, price: true, condition: true, photos: true, category: { select: { id: true, name: true } }, seller: { select: { name: true } } } });
    relatedListings = fallback.map(({ seller: memberDetails, ...item }) => ({ ...item, member: memberDetails }));
  }
  const { seller: memberDetails, ...listingDetails } = listing;
  return Response.json({ listing: { ...listingDetails, member: memberDetails, currentMemberId: member.id, isSaved: Boolean(savedListing) }, relatedListings });
});

export const PATCH = auth(async (request, context: RouteContext<"/api/listings/[id]">) => {
  const member = requireMember(request.auth?.user, "Sign in to manage Listings.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const { id } = await context.params;
  const current = await prisma.listing.findFirst({ where: { id, sellerId: member.id, collegeId: member.collegeId } });
  if (!current) return Response.json({ error: "Listing not found." }, { status: 404 });
  let body: unknown;
  try { body = request.headers.get("content-type")?.includes("application/json") ? await request.json() : null; } catch { body = null; }
  if (body && typeof body === "object" && "status" in body) {
    const editableStatuses: string[] = [ListingStatus.AVAILABLE, ListingStatus.RESERVED, ListingStatus.SOLD];
    const targetStatuses: string[] = [...editableStatuses, ListingStatus.REMOVED];
    if (typeof body.status !== "string" || !targetStatuses.includes(body.status) || !editableStatuses.includes(current.status)) return Response.json({ error: "This Listing cannot change to that status." }, { status: 400 });
    await prisma.listing.update({ where: { id }, data: { status: body.status as ListingStatus } });
    if (body.status === ListingStatus.REMOVED) await removeListingPhotos(current.photos);
    return Response.json({ status: body.status });
  }
  if (current.status !== ListingStatus.REJECTED) return Response.json({ error: "Only rejected Listings can be edited and resubmitted." }, { status: 409 });
  const parsedForm = await parseListingFormData(request);
  if (parsedForm instanceof Response) return parsedForm;
  const { form, data } = parsedForm;
  const category = await resolveCategory(member.collegeId, data.categoryId, data.categoryName);
  if (category instanceof Response) return category;
  const photoEntries = form.getAll("photos");
  const uploaded = photoEntries.some((entry) => entry instanceof File && entry.size > 0) ? await saveListingPhotos(photoEntries) : current.photos;
  if (uploaded instanceof Response) return uploaded;
  const { title, description, price, condition, meetupSpot } = data;
  try {
    await prisma.listing.update({ where: { id }, data: { title, description, price, condition, meetupSpot: meetupSpot || null, categoryId: category.id, photos: uploaded, status: ListingStatus.PENDING, reviewReason: null } });
  } catch (error) {
    if (uploaded !== current.photos) await removeListingPhotos(uploaded);
    throw error;
  }
  if (uploaded !== current.photos) await removeListingPhotos(current.photos);
  return Response.json({ status: ListingStatus.PENDING });
});

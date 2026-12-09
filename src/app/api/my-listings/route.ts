import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { parseListingFormData, resolveCategory } from "@/lib/listing-form";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";
import { removeListingPhotos, saveListingPhotos } from "@/lib/listing-upload";

export const GET = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to manage Listings.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const [listings, categories] = await Promise.all([
    prisma.listing.findMany({ where: { sellerId: member.id, collegeId: member.collegeId, status: { not: ListingStatus.REMOVED } }, orderBy: { updatedAt: "desc" }, include: { category: { select: { id: true, name: true } } } }),
    prisma.category.findMany({ where: { OR: [{ collegeId: null }, { collegeId: member.collegeId }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return Response.json({ listings, categories });
});

export const POST = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to post a Listing.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const parsedForm = await parseListingFormData(request);
  if (parsedForm instanceof Response) return parsedForm;
  const { form, data } = parsedForm;
  const category = await resolveCategory(member.collegeId, data.categoryId, data.categoryName);
  if (category instanceof Response) return category;
  const photos = await saveListingPhotos(form.getAll("photos"));
  if (photos instanceof Response) return photos;
  const { title, description, price, condition, meetupSpot } = data;
  let listing;
  try {
    listing = await prisma.listing.create({ data: { title, description, price, condition, categoryId: category.id, collegeId: member.collegeId, sellerId: member.id, photos, meetupSpot: meetupSpot || null, status: ListingStatus.PENDING } });
  } catch (error) {
    await removeListingPhotos(photos);
    throw error;
  }
  return Response.json({ listing }, { status: 201 });
});

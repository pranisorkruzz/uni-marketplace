import { auth } from "@/auth";
import { parseListingFormData, resolveCategory } from "@/lib/listing-form";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { removeListingPhotos, saveListingPhotos } from "@/lib/listing-upload";
import { createListingRecord, listCategoryOptions, listMyListings } from "@/lib/db/queries/listings";

export const GET = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to manage Listings.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const [listings, categories] = await Promise.all([
    listMyListings(member.id, member.collegeId),
    listCategoryOptions(member.collegeId),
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
    listing = await createListingRecord({
      title,
      description,
      price,
      condition,
      categoryId: category.id,
      collegeId: member.collegeId,
      sellerId: member.id,
      photos,
      meetupSpot: meetupSpot || null,
    });
  } catch (error) {
    await removeListingPhotos(photos);
    throw error;
  }
  return Response.json({ listing }, { status: 201 });
});

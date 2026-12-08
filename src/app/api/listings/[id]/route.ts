import { auth } from "@/auth";
import { ListingCondition, ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { saveListingPhotos } from "@/lib/listing-upload";
import { resolveCategory } from "@/app/api/my-listings/route";
import { z } from "zod";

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
    const allowed: string[] = [ListingStatus.AVAILABLE, ListingStatus.RESERVED, ListingStatus.SOLD, ListingStatus.REMOVED];
    if (typeof body.status !== "string" || !allowed.includes(body.status) || !allowed.includes(current.status)) return Response.json({ error: "This Listing cannot change to that status." }, { status: 400 });
    await prisma.listing.update({ where: { id }, data: { status: body.status as ListingStatus } });
    return Response.json({ status: body.status });
  }
  if (current.status !== ListingStatus.REJECTED) return Response.json({ error: "Only rejected Listings can be edited and resubmitted." }, { status: 409 });
  const form = await request.formData();
  const schema = z.object({ title: z.string().trim().min(3).max(120), description: z.string().trim().min(10).max(5000), price: z.coerce.number().int().min(0).max(100000000), condition: z.enum(ListingCondition), categoryId: z.string().optional(), categoryName: z.string().trim().max(60).optional(), meetupSpot: z.string().trim().max(200).optional() });
  const parsed = schema.safeParse(Object.fromEntries(["title", "description", "price", "condition", "categoryId", "categoryName", "meetupSpot"].map((key) => [key, form.get(key) ?? undefined])));
  if (!parsed.success) return Response.json({ error: "Check the Listing details and try again." }, { status: 400 });
  const category = await resolveCategory(member.collegeId, parsed.data.categoryId, parsed.data.categoryName);
  if (category instanceof Response) return category;
  const photoEntries = form.getAll("photos");
  const uploaded = photoEntries.some((entry) => entry instanceof File && entry.size > 0) ? await saveListingPhotos(photoEntries) : current.photos;
  if (uploaded instanceof Response) return uploaded;
  const { title, description, price, condition, meetupSpot } = parsed.data;
  await prisma.listing.update({ where: { id }, data: { title, description, price, condition, meetupSpot: meetupSpot || null, categoryId: category.id, photos: uploaded, status: ListingStatus.PENDING, reviewReason: null } });
  return Response.json({ status: ListingStatus.PENDING });
});

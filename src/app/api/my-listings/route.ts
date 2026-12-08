import { auth } from "@/auth";
import { ListingCondition, ListingStatus } from "@/generated/prisma/client";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";
import { saveListingPhotos } from "@/lib/listing-upload";
import { z } from "zod";

const schema = z.object({ title: z.string().trim().min(3).max(120), description: z.string().trim().min(10).max(5000), price: z.coerce.number().int().min(0).max(100000000), condition: z.enum(ListingCondition), categoryId: z.string().optional(), categoryName: z.string().trim().max(60).optional(), meetupSpot: z.string().trim().max(200).optional() });

export const GET = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to manage Listings.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const [listings, categories] = await Promise.all([
    prisma.listing.findMany({ where: { sellerId: member.id, collegeId: member.collegeId }, orderBy: { updatedAt: "desc" }, include: { category: { select: { id: true, name: true } } } }),
    prisma.category.findMany({ where: { OR: [{ collegeId: null }, { collegeId: member.collegeId }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return Response.json({ listings, categories });
});

export const POST = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to post a Listing.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(["title", "description", "price", "condition", "categoryId", "categoryName", "meetupSpot"].map((key) => [key, form.get(key) ?? undefined])));
  if (!parsed.success) return Response.json({ error: "Check the Listing details and try again." }, { status: 400 });
  const photos = await saveListingPhotos(form.getAll("photos"));
  if (photos instanceof Response) return photos;
  const category = await resolveCategory(member.collegeId, parsed.data.categoryId, parsed.data.categoryName);
  if (category instanceof Response) return category;
  const { title, description, price, condition, meetupSpot } = parsed.data;
  const listing = await prisma.listing.create({ data: { title, description, price, condition, categoryId: category.id, collegeId: member.collegeId, sellerId: member.id, photos, meetupSpot: meetupSpot || null, status: ListingStatus.PENDING } });
  return Response.json({ listing }, { status: 201 });
});

export async function resolveCategory(collegeId: string, categoryId?: string, categoryName?: string) {
  if (categoryId) {
    const category = await prisma.category.findFirst({ where: { id: categoryId, OR: [{ collegeId: null }, { collegeId }] }, select: { id: true } });
    return category ?? Response.json({ error: "Choose a Category from your College." }, { status: 400 });
  }
  const name = categoryName?.trim();
  if (!name) return Response.json({ error: "Choose a Category or enter a new one." }, { status: 400 });
  const slugBase = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "category";
  const existing = await prisma.category.findFirst({ where: { collegeId, slug: { startsWith: slugBase } }, select: { id: true, name: true, slug: true } });
  if (existing?.name.toLowerCase() === name.toLowerCase()) return { id: existing.id };
  const suffix = existing ? `-${Date.now().toString(36)}` : "";
  return prisma.category.create({ data: { name, slug: `${slugBase}${suffix}`, collegeId }, select: { id: true } });
}

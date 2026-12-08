import { ListingCondition } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const listingSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(5000),
  price: z.coerce.number().int().min(0).max(100000000),
  condition: z.enum(ListingCondition),
  categoryId: z.string().optional(),
  categoryName: z.string().trim().max(60).optional(),
  meetupSpot: z.string().trim().max(200).optional(),
});

const listingFields = ["title", "description", "price", "condition", "categoryId", "categoryName", "meetupSpot"] as const;

export async function parseListingFormData(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Send a valid multipart form." }, { status: 400 });
  }
  const parsed = listingSchema.safeParse(
    Object.fromEntries(listingFields.map((key) => [key, form.get(key) ?? undefined])),
  );
  if (!parsed.success) {
    return Response.json({ error: "Check the Listing details and try again." }, { status: 400 });
  }
  return { form, data: parsed.data };
}

export async function resolveCategory(collegeId: string, categoryId?: string, categoryName?: string) {
  if (categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: categoryId, OR: [{ collegeId: null }, { collegeId }] },
      select: { id: true },
    });
    return category ?? Response.json({ error: "Choose a Category from your College." }, { status: 400 });
  }
  const name = categoryName?.trim();
  if (!name) return Response.json({ error: "Choose a Category or enter a new one." }, { status: 400 });
  const existingByName = await prisma.category.findFirst({
    where: { OR: [{ collegeId: null }, { collegeId }], name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existingByName) return { id: existingByName.id };

  const slugBase =
    name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "category";
  const existingSlug = await prisma.category.findFirst({
    where: { collegeId, slug: slugBase },
    select: { id: true },
  });
  const suffix = existingSlug ? `-${Date.now().toString(36)}` : "";
  return prisma.category.create({ data: { name, slug: `${slugBase}${suffix}`, collegeId }, select: { id: true } });
}

import { categorySlug } from "@/lib/category-admin";
import { createCategoryRecord, findCategoryByNameInScope, findCategoryBySlug, findCategoryForResolver } from "@/lib/db/queries/categories";
import { LISTING_CONDITIONS } from "@/types/db";
import { z } from "zod";

const listingSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(5000),
  price: z.coerce.number().int().min(0).max(100000000),
  condition: z.enum(LISTING_CONDITIONS),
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
    const category = await findCategoryForResolver(categoryId, collegeId);
    return category ?? Response.json({ error: "Choose a Category from your College." }, { status: 400 });
  }
  const name = categoryName?.trim();
  if (!name) return Response.json({ error: "Choose a Category or enter a new one." }, { status: 400 });
  const existingByName = await findCategoryByNameInScope(name, collegeId);
  if (existingByName) return { id: existingByName.id };

  const slugBase = categorySlug(name);
  const existingSlug = await findCategoryBySlug(collegeId, slugBase);
  const suffix = existingSlug ? `-${Date.now().toString(36)}` : "";
  return createCategoryRecord({ name, slug: `${slugBase}${suffix}`, collegeId });
}

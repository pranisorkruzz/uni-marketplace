import { z } from "zod";
import { auth } from "@/auth";
import { categoryNameTaken, isCategoryInUseError, uniqueCategorySlug } from "@/lib/category-admin";
import { createCategoryRecord, deleteCategoryRecord, findCategoryInScope, getCategoryWithListingCount, listCategoriesWithListingCount, updateCategoryRecord } from "@/lib/db/queries/categories";

const createSchema = z.object({ name: z.string().trim().min(2).max(60) });
const updateSchema = createSchema.extend({ categoryId: z.string().min(1) });
const deleteSchema = z.object({ categoryId: z.string().min(1) });

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const categories = await listCategoriesWithListingCount(null);
  return Response.json({ categories });
});

export const POST = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Category name." }, { status: 400 }); }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Enter a Category name between 2 and 60 characters." }, { status: 400 });
  if (await categoryNameTaken(parsed.data.name, null)) return Response.json({ error: "A default Category with this name already exists." }, { status: 409 });
  const category = await createCategoryRecord({
    name: parsed.data.name,
    slug: await uniqueCategorySlug(parsed.data.name, null),
    collegeId: null,
  });
  return Response.json({ category }, { status: 201 });
});

export const PATCH = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Category name." }, { status: 400 }); }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Enter a Category name between 2 and 60 characters." }, { status: 400 });
  const { categoryId, name } = parsed.data;
  const category = await findCategoryInScope(categoryId, null);
  if (!category) return Response.json({ error: "Default Category not found." }, { status: 404 });
  if (await categoryNameTaken(name, null, categoryId)) return Response.json({ error: "A default Category with this name already exists." }, { status: 409 });
  const slug = await uniqueCategorySlug(name, null, categoryId);
  const updated = await updateCategoryRecord(categoryId, name, slug);
  return Response.json({ category: updated });
});

export const DELETE = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Choose a Category to delete." }, { status: 400 }); }
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Choose a Category to delete." }, { status: 400 });
  const category = await getCategoryWithListingCount(parsed.data.categoryId, null);
  if (!category) return Response.json({ error: "Default Category not found." }, { status: 404 });
  if (category.listingCount > 0) return Response.json({ error: "This Category still has Listings across Colleges. Remove or reassign them before deleting it." }, { status: 409 });
  try {
    await deleteCategoryRecord(category.id);
  } catch (error) {
    if (isCategoryInUseError(error)) return Response.json({ error: "This Category still has Listings across Colleges. Remove or reassign them before deleting it." }, { status: 409 });
    throw error;
  }
  return Response.json({ deleted: category.id });
});

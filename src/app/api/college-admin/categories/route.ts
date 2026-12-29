import { z } from "zod";
import { auth } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/member-access";
import { categoryNameTaken, isCategoryInUseError, uniqueCategorySlug } from "@/lib/category-admin";
import { deleteCategoryRecord, findCategoryInScope, getCategoryWithListingCount, listCategoriesWithListingCount, updateCategoryRecord } from "@/lib/db/queries/categories";

const renameSchema = z.object({ categoryId: z.string().min(1), name: z.string().trim().min(2).max(60) });
const deleteSchema = z.object({ categoryId: z.string().min(1) });

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const categories = await listCategoriesWithListingCount(session!.user.collegeId!);
  return Response.json({ categories });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session, { force: true })) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Category name." }, { status: 400 }); }
  const parsed = renameSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Enter a Category name between 2 and 60 characters." }, { status: 400 });
  const { categoryId, name } = parsed.data;
  const collegeId = session!.user.collegeId!;
  const category = await findCategoryInScope(categoryId, collegeId);
  if (!category) return Response.json({ error: "Category not found in your College." }, { status: 404 });
  if (await categoryNameTaken(name, collegeId, categoryId)) return Response.json({ error: "A Category with this name already exists." }, { status: 409 });
  const slug = await uniqueCategorySlug(name, collegeId, categoryId);
  const updated = await updateCategoryRecord(categoryId, name, slug);
  return Response.json({ category: updated });
});

export const DELETE = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session, { force: true })) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Choose a Category to delete." }, { status: 400 }); }
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Choose a Category to delete." }, { status: 400 });
  const category = await getCategoryWithListingCount(parsed.data.categoryId, session!.user.collegeId!);
  if (!category) return Response.json({ error: "Category not found in your College." }, { status: 404 });
  if (category.listingCount > 0) return Response.json({ error: "This Category still has Listings. Reassign or remove them before deleting it." }, { status: 409 });
  try {
    await deleteCategoryRecord(category.id);
  } catch (error) {
    if (isCategoryInUseError(error)) return Response.json({ error: "This Category still has Listings. Reassign or remove them before deleting it." }, { status: 409 });
    throw error;
  }
  return Response.json({ deleted: category.id });
});

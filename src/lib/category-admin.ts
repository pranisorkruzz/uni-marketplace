import { duplicateCategoryNameExists, findCategoryBySlug } from "@/lib/db/queries/categories";
import { isForeignKeyViolation } from "@/lib/db/errors";

export function categorySlug(name: string) {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "category";
}

export async function uniqueCategorySlug(name: string, collegeId: string | null, excludeId?: string) {
  const base = categorySlug(name);
  const clash = await findCategoryBySlug(collegeId, base, excludeId);
  return clash ? `${base}-${Date.now().toString(36)}` : base;
}

export async function categoryNameTaken(name: string, collegeId: string | null, excludeId?: string) {
  const duplicate = await duplicateCategoryNameExists(name, collegeId, excludeId);
  return duplicate !== null;
}

export function isCategoryInUseError(error: unknown) {
  return isForeignKeyViolation(error, "Listing_categoryId_fkey");
}

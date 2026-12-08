import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export function categorySlug(name: string) {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "category";
}

export async function uniqueCategorySlug(name: string, collegeId: string | null, excludeId?: string) {
  const base = categorySlug(name);
  const clash = await prisma.category.findFirst({
    where: { collegeId, slug: base, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  return clash ? `${base}-${Date.now().toString(36)}` : base;
}

export async function categoryNameTaken(name: string, collegeId: string | null, excludeId?: string) {
  const scope = collegeId === null ? [{ collegeId: null }] : [{ collegeId: null }, { collegeId }];
  const duplicate = await prisma.category.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, OR: scope, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  return duplicate !== null;
}

export function isCategoryInUseError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
}

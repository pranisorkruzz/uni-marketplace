import { auth } from "@/auth";
import { ListingCondition, ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/member-access";

const conditions = Object.values(ListingCondition);

export const GET = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to browse Listings.");
  if (member instanceof Response) return member;

  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim() ?? "";
  const categoryId = params.get("category")?.trim();
  const condition = params.get("condition");
  const minPrice = readPrice(params.get("minPrice"));
  const maxPrice = readPrice(params.get("maxPrice"));
  if (minPrice === false || maxPrice === false || (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)) {
    return Response.json({ error: "Enter a valid NPR price range." }, { status: 400 });
  }
  if (condition && !conditions.includes(condition as ListingCondition)) return Response.json({ error: "Choose a valid condition." }, { status: 400 });

  const [categories, listings] = await Promise.all([
    prisma.category.findMany({
      where: {
        OR: [
          { collegeId: null },
          { collegeId: member.collegeId, listings: { some: { collegeId: member.collegeId, status: ListingStatus.AVAILABLE } } },
        ],
      },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true },
    }),
    prisma.listing.findMany({
      where: {
        collegeId: member.collegeId,
        status: ListingStatus.AVAILABLE,
        seller: { status: "ACTIVE" },
        ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" as const } }, { description: { contains: query, mode: "insensitive" as const } }] } : {}),
        ...(categoryId ? { category: { id: categoryId, OR: [{ collegeId: null }, { collegeId: member.collegeId }] } } : {}),
        ...(condition ? { condition: condition as ListingCondition } : {}),
        ...(minPrice !== undefined || maxPrice !== undefined ? { price: { ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } } : {}),
      },
      orderBy: [{ createdAt: "desc" }],
      take: 100,
      select: {
        id: true, title: true, price: true, condition: true, photos: true,
        category: { select: { id: true, name: true } },
        seller: { select: { name: true } },
      },
    }),
  ]);

  return Response.json({ categories, listings: listings.map(({ seller, ...listing }) => ({ ...listing, member: seller })) });
});

function readPrice(value: string | null): number | undefined | false {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : false;
}

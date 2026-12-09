import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const [colleges, activeColleges, members, activeMembers, listings, availableListings] = await Promise.all([
    prisma.college.count(),
    prisma.college.count({ where: { status: "ACTIVE" } }),
    prisma.user.count({ where: { role: "MEMBER" } }),
    prisma.user.count({ where: { role: "MEMBER", status: "ACTIVE" } }),
    prisma.listing.count({ where: { status: { not: ListingStatus.REMOVED } } }),
    prisma.listing.count({ where: { status: "AVAILABLE" } }),
  ]);
  return Response.json({
    counts: { colleges, members, listings },
    active: { colleges: activeColleges, members: activeMembers, listings: availableListings },
  });
});

import { auth } from "@/auth";
import { ConversationSafetyStatus, ListingStatus } from "@/generated/prisma/client";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!session) return Response.json({ error: "Sign in to view your College overview." }, { status: 401 });
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const collegeId = session.user.collegeId!;
  const [college, pendingMembers, activeMembers, pendingListings, availableListings, categories, openSafetyReports] = await Promise.all([
    prisma.college.findUnique({ where: { id: collegeId }, select: { id: true, name: true, city: true, slug: true, status: true } }),
    prisma.user.count({ where: { collegeId, role: "MEMBER", status: "PENDING" } }),
    prisma.user.count({ where: { collegeId, role: "MEMBER", status: "ACTIVE" } }),
    prisma.listing.count({ where: { collegeId, status: ListingStatus.PENDING } }),
    prisma.listing.count({ where: { collegeId, status: ListingStatus.AVAILABLE } }),
    prisma.category.count({ where: { collegeId } }),
    prisma.conversation.count({ where: { safetyStatus: { in: [ConversationSafetyStatus.FLAGGED, ConversationSafetyStatus.REPORTED] }, listing: { collegeId }, buyer: { collegeId }, seller: { collegeId } } }),
  ]);
  if (!college) return Response.json({ error: "College not found." }, { status: 404 });
  return Response.json({ college, counts: { pendingMembers, activeMembers, pendingListings, availableListings, categories, openSafetyReports } });
});

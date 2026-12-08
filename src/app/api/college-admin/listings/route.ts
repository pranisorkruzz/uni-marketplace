import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const listings = await prisma.listing.findMany({ where: { collegeId: session!.user.collegeId!, status: ListingStatus.PENDING }, orderBy: { createdAt: "asc" }, include: { category: { select: { name: true } }, seller: { select: { name: true, email: true } } } });
  return Response.json({ listings: listings.map(({ seller: member, ...listing }) => ({ ...listing, member })) });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !("action" in body) || (body.action !== "APPROVE" && body.action !== "REJECT")) return Response.json({ error: "Choose a Listing and an action." }, { status: 400 });
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  const status = body.action === "APPROVE" ? ListingStatus.AVAILABLE : ListingStatus.REJECTED;
  const result = await prisma.listing.updateMany({ where: { id: body.listingId, collegeId: session!.user.collegeId!, status: ListingStatus.PENDING }, data: { status, reviewReason: status === ListingStatus.REJECTED ? reason : null } });
  if (!result.count) return Response.json({ error: "Pending Listing not found." }, { status: 404 });
  return Response.json({ status, reviewReason: status === ListingStatus.REJECTED ? reason : null });
});

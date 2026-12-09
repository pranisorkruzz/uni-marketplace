import { auth } from "@/auth";
import { ConversationSafetyStatus } from "@/generated/prisma/client";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const conversations = await prisma.conversation.findMany({
    where: { safetyStatus: { in: [ConversationSafetyStatus.FLAGGED, ConversationSafetyStatus.REPORTED] }, listing: { collegeId: session!.user.collegeId! }, buyer: { collegeId: session!.user.collegeId! }, seller: { collegeId: session!.user.collegeId! } },
    orderBy: { safetyUpdatedAt: "desc" },
    select: { id: true, safetyStatus: true, safetyReason: true, safetySummary: true, safetyUpdatedAt: true, listing: { select: { title: true } }, buyer: { select: { id: true, name: true } }, seller: { select: { id: true, name: true } }, messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, body: true, createdAt: true, sender: { select: { id: true, name: true } } } } },
  });
  return Response.json({ conversations });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid review action." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("conversationId" in body) || typeof body.conversationId !== "string" || !("action" in body) || (body.action !== "DISMISS" && body.action !== "SUSPEND")) return Response.json({ error: "Choose dismiss or suspend." }, { status: 400 });
  const conversation = await prisma.conversation.findFirst({ where: { id: body.conversationId, listing: { collegeId: session!.user.collegeId! }, buyer: { collegeId: session!.user.collegeId! }, seller: { collegeId: session!.user.collegeId! } }, select: { id: true, buyerId: true, sellerId: true, safetyStatus: true } });
  if (!conversation || (conversation.safetyStatus !== ConversationSafetyStatus.FLAGGED && conversation.safetyStatus !== ConversationSafetyStatus.REPORTED)) return Response.json({ error: "Safety report not found." }, { status: 404 });
  if (body.action === "DISMISS") {
    await prisma.conversation.update({ where: { id: conversation.id }, data: { safetyStatus: ConversationSafetyStatus.DISMISSED, safetyUpdatedAt: new Date() } });
    return Response.json({ status: ConversationSafetyStatus.DISMISSED });
  }
  if (!("memberId" in body) || typeof body.memberId !== "string" || ![conversation.buyerId, conversation.sellerId].includes(body.memberId)) return Response.json({ error: "Choose a participant to suspend." }, { status: 400 });
  const suspended = await prisma.user.updateMany({ where: { id: body.memberId, collegeId: session!.user.collegeId!, role: "MEMBER", status: "ACTIVE" }, data: { status: "SUSPENDED", statusReason: "Suspended after College Admin safety review" } });
  if (!suspended.count) return Response.json({ error: "This member is not active." }, { status: 409 });
  await prisma.conversation.update({ where: { id: conversation.id }, data: { safetyStatus: ConversationSafetyStatus.DISMISSED, safetyUpdatedAt: new Date() } });
  return Response.json({ status: ConversationSafetyStatus.DISMISSED, suspended: true });
});

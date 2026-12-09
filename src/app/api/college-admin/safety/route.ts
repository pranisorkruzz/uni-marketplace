import { auth } from "@/auth";
import { ConversationSafetyStatus, MessageSafetyCategory } from "@/generated/prisma/client";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { prisma } from "@/lib/prisma";

const safetyCategories = Object.values(MessageSafetyCategory);
const scope = (collegeId: string) => ({ listing: { collegeId }, buyer: { collegeId }, seller: { collegeId } });

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const conversationId = params.get("conversationId");
  const categoryParam = params.get("category") ?? "ALL";
  if (categoryParam !== "ALL" && !safetyCategories.includes(categoryParam as MessageSafetyCategory)) return Response.json({ error: "Unknown safety category." }, { status: 400 });
  const collegeId = session!.user.collegeId!;
  const messagesWhere = { safetyCategory: categoryParam === "ALL" ? { not: null } : categoryParam as MessageSafetyCategory, safetyDismissedAt: null };
  if (conversationId) {
    const conversation = await prisma.conversation.findFirst({ where: { id: conversationId, ...scope(collegeId) }, select: { id: true, safetyStatus: true, safetyReason: true, safetyUpdatedAt: true, listing: { select: { title: true } }, buyer: { select: { id: true, name: true } }, seller: { select: { id: true, name: true } }, messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, body: true, createdAt: true, sender: { select: { id: true, name: true } }, safetyCategory: true, safetyReason: true, safetyDismissedAt: true } } } });
    if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
    return Response.json({ conversation });
  }
  const queueWhere = categoryParam === "USER_REPORTED"
    ? { ...scope(collegeId), OR: [{ safetyStatus: ConversationSafetyStatus.REPORTED }, { messages: { some: messagesWhere } }] }
    : { ...scope(collegeId), messages: { some: messagesWhere } };
  const conversations = await prisma.conversation.findMany({
    where: queueWhere,
    orderBy: { safetyUpdatedAt: "desc" },
    select: { id: true, safetyStatus: true, safetyReason: true, safetyUpdatedAt: true, listing: { select: { title: true } }, buyer: { select: { id: true, name: true } }, seller: { select: { id: true, name: true } }, messages: { where: messagesWhere, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, body: true, createdAt: true, sender: { select: { id: true, name: true } }, safetyCategory: true, safetyReason: true, safetyDismissedAt: true } } },
  });
  const counts = await Promise.all(safetyCategories.map(async (category) => [category, await prisma.message.count({ where: { ...messagesWhere, safetyCategory: category, conversation: scope(collegeId) } })] as const));
  return Response.json({ conversations, counts: Object.fromEntries(counts), reportedCount: counts.find(([category]) => category === MessageSafetyCategory.USER_REPORTED)?.[1] ?? 0 });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid review action." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("conversationId" in body) || typeof body.conversationId !== "string" || !("action" in body) || (body.action !== "DISMISS" && body.action !== "SUSPEND")) return Response.json({ error: "Choose dismiss or suspend." }, { status: 400 });
  const conversation = await prisma.conversation.findFirst({ where: { id: body.conversationId, ...scope(session!.user.collegeId!) }, select: { id: true, buyerId: true, sellerId: true, safetyStatus: true } });
  if (!conversation || (conversation.safetyStatus !== ConversationSafetyStatus.FLAGGED && conversation.safetyStatus !== ConversationSafetyStatus.REPORTED && !(await prisma.message.count({ where: { conversationId: conversation.id, safetyCategory: { not: null }, safetyDismissedAt: null } })))) return Response.json({ error: "Safety report not found." }, { status: 404 });
  if (body.action === "SUSPEND") {
    if (!("memberId" in body) || typeof body.memberId !== "string" || ![conversation.buyerId, conversation.sellerId].includes(body.memberId)) return Response.json({ error: "Choose a participant to suspend." }, { status: 400 });
    const suspended = await prisma.user.updateMany({ where: { id: body.memberId, collegeId: session!.user.collegeId!, role: "MEMBER", status: "ACTIVE" }, data: { status: "SUSPENDED", statusReason: "Suspended after College Admin safety review" } });
    if (!suspended.count) return Response.json({ error: "This member is not active." }, { status: 409 });
  }
  await prisma.$transaction([
    prisma.message.updateMany({ where: { conversationId: conversation.id, safetyCategory: { not: null }, safetyDismissedAt: null }, data: { safetyDismissedAt: new Date() } }),
    prisma.conversation.update({ where: { id: conversation.id }, data: { safetyStatus: ConversationSafetyStatus.DISMISSED, safetyUpdatedAt: new Date() } }),
  ]);
  return Response.json({ status: ConversationSafetyStatus.DISMISSED, suspended: body.action === "SUSPEND" });
});

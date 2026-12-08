import { auth } from "@/auth";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { findMemberConversation } from "@/lib/conversation-access";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request, context: RouteContext<"/api/conversations/[id]/messages">) => {
  const member = requireMember(request.auth?.user, "Sign in to view Messages.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const { id } = await context.params;
  const conversation = await findMemberConversation(id, member.id, member.collegeId);
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const afterId = new URL(request.url).searchParams.get("after");
  const cursor = afterId ? await prisma.message.findFirst({ where: { id: afterId, conversationId: id }, select: { id: true, createdAt: true } }) : null;
  if (afterId && !cursor) return Response.json({ error: "Invalid Message cursor." }, { status: 400 });
  const messages = await prisma.message.findMany({ where: { conversationId: id, ...(cursor ? { OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] } : {}) }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, body: true, senderId: true, createdAt: true } });
  return Response.json({ messages });
});

export const POST = auth(async (request, context: RouteContext<"/api/conversations/[id]/messages">) => {
  const member = requireMember(request.auth?.user, "Sign in to send Messages.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const { id } = await context.params;
  const conversation = await findMemberConversation(id, member.id, member.collegeId);
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Message." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("message" in body) || typeof body.message !== "string") return Response.json({ error: "Enter a Message." }, { status: 400 });
  const messageText = body.message.trim();
  if (!messageText || messageText.length > 2000) return Response.json({ error: "Messages must be between 1 and 2,000 characters." }, { status: 400 });
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({ data: { conversationId: id, senderId: member.id, body: messageText } });
    await tx.conversation.update({ where: { id }, data: { updatedAt: created.createdAt } });
    return created;
  });
  return Response.json({ message }, { status: 201 });
});

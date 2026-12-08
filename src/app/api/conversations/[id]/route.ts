import { auth } from "@/auth";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { findMemberConversation } from "@/lib/conversation-access";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request, context: RouteContext<"/api/conversations/[id]">) => {
  const member = requireMember(request.auth?.user, "Sign in to view this Conversation.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const { id } = await context.params;
  const access = await findMemberConversation(id, member.id, member.collegeId);
  if (!access) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const conversation = await prisma.conversation.findUnique({ where: { id }, select: { listing: { select: { id: true, title: true } }, buyerId: true, buyer: { select: { id: true, name: true } }, seller: { select: { id: true, name: true } } } });
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  return Response.json({ conversation: { listing: conversation.listing, otherParticipant: conversation.buyerId === member.id ? conversation.seller : conversation.buyer, currentMemberId: member.id } });
});

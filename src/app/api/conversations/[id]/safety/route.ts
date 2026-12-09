import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { findMemberConversation } from "@/lib/conversation-access";
import { reportConversation } from "@/lib/conversation-safety";
import { prisma } from "@/lib/prisma";

export const POST = auth(async (request, context: RouteContext<"/api/conversations/[id]/safety">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to manage chat safety.");
  if (member instanceof Response) return member;
  const { id } = await context.params;
  const conversation = await findMemberConversation(id, member.id, member.collegeId);
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Choose report or block." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("action" in body) || (body.action !== "REPORT" && body.action !== "BLOCK")) return Response.json({ error: "Choose report or block." }, { status: 400 });
  const otherId = conversation.buyerId === member.id ? conversation.seller.id : conversation.buyer.id;
  if (body.action === "BLOCK") {
    await prisma.userBlock.upsert({ where: { blockerId_blockedId: { blockerId: member.id, blockedId: otherId } }, create: { blockerId: member.id, blockedId: otherId }, update: {} });
    return Response.json({ blocked: true });
  }
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
  await reportConversation(id, member.id, reason);
  return Response.json({ reported: true });
});

import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { findMemberConversation } from "@/lib/db/queries/conversations";

export const GET = auth(async (request, context: RouteContext<"/api/conversations/[id]">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to view this Conversation.");
  if (member instanceof Response) return member;
  const { id } = await context.params;
  const conversation = await findMemberConversation(id, member.id, member.collegeId);
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  return Response.json({
    conversation: {
      listing: { id: conversation.listing.id, title: conversation.listing.title },
      otherParticipant: conversation.buyerId === member.id ? conversation.seller : conversation.buyer,
      currentMemberId: member.id,
    },
  });
});

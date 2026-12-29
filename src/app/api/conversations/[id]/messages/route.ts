import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { createConversationMessage, findMemberConversation, findMemberConversationWithMessages } from "@/lib/db/queries/conversations";
import { flagMessageForReview } from "@/lib/conversation-safety";
import { scheduleAfter } from "@/lib/schedule-after";
import { withPerf } from "@/lib/perf";

export const maxDuration = 20;

export const GET = withPerf("GET /api/conversations/[id]/messages", auth(async (request, context: RouteContext<"/api/conversations/[id]/messages">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to view Messages.");
  if (member instanceof Response) return member;
  const { id } = await context.params;
  const afterId = new URL(request.url).searchParams.get("after") ?? undefined;
  const data = await findMemberConversationWithMessages(id, member.id, member.collegeId, afterId);
  if (!data) return Response.json({ error: "Conversation not found." }, { status: 404 });
  return Response.json({ messages: data.messages });
}));

export const POST = withPerf("POST /api/conversations/[id]/messages", auth(async (request, context: RouteContext<"/api/conversations/[id]/messages">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to send Messages.", { force: true });
  if (member instanceof Response) return member;
  const { id } = await context.params;
  const conversation = await findMemberConversation(id, member.id, member.collegeId);
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  if (conversation.listing.status !== "AVAILABLE" && conversation.listing.status !== "RESERVED") {
    return Response.json({ error: "This Listing is no longer active." }, { status: 400 });
  }
  if (conversation.isBlocked) return Response.json({ error: "Messaging is unavailable for this conversation." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Message." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("message" in body) || typeof body.message !== "string") return Response.json({ error: "Enter a Message." }, { status: 400 });
  const messageText = body.message.trim();
  if (!messageText || messageText.length > 2000) return Response.json({ error: "Messages must be between 1 and 2,000 characters." }, { status: 400 });
  try {
    const message = await createConversationMessage(id, member.id, messageText);
    scheduleAfter(() => flagMessageForReview(id, message.id, member.id, messageText).catch((error) => console.error("Message safety classification failed.", error)));
    return Response.json({ message }, { status: 201 });
  } catch (error) {
    console.error("Failed to send Message:", error);
    return Response.json({ error: "Message could not be sent." }, { status: 500 });
  }
}));

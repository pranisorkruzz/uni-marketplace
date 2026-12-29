import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { createConversationWithMessage } from "@/lib/db/queries/conversations";
import { flagMessageForReview } from "@/lib/conversation-safety";
import { scheduleAfter } from "@/lib/schedule-after";
import { findConversationStartForBuyer, listMemberConversations } from "@/lib/db/queries/conversations";
import { withPerf } from "@/lib/perf";

export const maxDuration = 20;

export const GET = withPerf("GET /api/conversations", auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to view your Conversations.");
  if (member instanceof Response) return member;
  const conversations = await listMemberConversations(member.id, member.collegeId);
  return Response.json({ conversations });
}));

export const POST = withPerf("POST /api/conversations", auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to message about a Listing.", { force: true });
  if (member instanceof Response) return member;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Listing and Message." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !("message" in body) || typeof body.message !== "string") return Response.json({ error: "Enter a Listing and Message." }, { status: 400 });
  const messageText = body.message.trim();
  if (!messageText || messageText.length > 2000) return Response.json({ error: "Messages must be between 1 and 2,000 characters." }, { status: 400 });
  const listing = await findConversationStartForBuyer(body.listingId, member.collegeId, member.id);
  if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
  if (listing.sellerId === member.id) return Response.json({ error: "You cannot start a Conversation on your own Listing." }, { status: 400 });
  if (listing.isBlocked) return Response.json({ error: "Messaging is unavailable for this conversation." }, { status: 403 });
  try {
    const { conversationId, message } = await createConversationWithMessage(listing.id, member.id, listing.sellerId, messageText);
    scheduleAfter(() => flagMessageForReview(conversationId, message.id, member.id, messageText).catch((error) => console.error("Message safety classification failed.", error)));
    return Response.json({ conversation: { id: conversationId }, message }, { status: 201 });
  } catch (error) {
    console.error("Failed to start Conversation:", error);
    return Response.json({ error: "Message could not be sent." }, { status: 500 });
  }
}));

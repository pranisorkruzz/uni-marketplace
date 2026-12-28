import { auth } from "@/auth";
import { after } from "next/server";
import { requireActiveMember } from "@/lib/member-access";
import { createConversationMessage } from "@/lib/conversation-message";
import { flagMessageForReview } from "@/lib/conversation-safety";
import { findListingForConversationStart, findOrCreateConversation, isBlockedBetween, listMemberConversations } from "@/lib/db/queries/conversations";

export const maxDuration = 20;

function scheduleAfter(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task();
  }
}

export const GET = auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to view your Conversations.");
  if (member instanceof Response) return member;
  const conversations = await listMemberConversations(member.id, member.collegeId);
  return Response.json({ conversations });
});

export const POST = auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to message about a Listing.");
  if (member instanceof Response) return member;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Listing and Message." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !("message" in body) || typeof body.message !== "string") return Response.json({ error: "Enter a Listing and Message." }, { status: 400 });
  const messageText = body.message.trim();
  if (!messageText || messageText.length > 2000) return Response.json({ error: "Messages must be between 1 and 2,000 characters." }, { status: 400 });
  const listing = await findListingForConversationStart(body.listingId, member.collegeId);
  if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
  if (listing.sellerId === member.id) return Response.json({ error: "You cannot start a Conversation on your own Listing." }, { status: 400 });
  if (await isBlockedBetween(member.id, listing.sellerId)) return Response.json({ error: "Messaging is unavailable for this conversation." }, { status: 403 });
  try {
    const conversation = await findOrCreateConversation(listing.id, member.id, listing.sellerId);
    const message = await createConversationMessage(conversation.id, member.id, messageText);
    scheduleAfter(() => flagMessageForReview(conversation.id, message.id, member.id, messageText).catch((error) => console.error("Message safety classification failed.", error)));
    return Response.json({ conversation, message }, { status: 201 });
  } catch (error) {
    console.error("Failed to start Conversation:", error);
    return Response.json({ error: "Message could not be sent." }, { status: 500 });
  }
});

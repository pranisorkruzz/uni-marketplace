import { auth } from "@/auth";
import { after } from "next/server";
import { ListingStatus } from "@/generated/prisma/client";
import { requireMember } from "@/lib/member-access";
import { createConversationMessage } from "@/lib/conversation-message";
import { findMemberConversation } from "@/lib/conversation-access";
import { prisma } from "@/lib/prisma";
import { isConversationBlocked, flagMessageForReview } from "@/lib/conversation-safety";

export const maxDuration = 20;

function scheduleAfter(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task();
  }
}

export const GET = auth(async (request, context: RouteContext<"/api/conversations/[id]/messages">) => {
  const member = requireMember(request.auth?.user, "Sign in to view Messages.");
  if (member instanceof Response) return member;
  const { id } = await context.params;
  const conversation = await findMemberConversation(id, member.id, member.collegeId);
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const afterId = new URL(request.url).searchParams.get("after");
  const messages = await prisma.message.findMany({
    where: { conversationId: id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}),
    select: { id: true, body: true, senderId: true, createdAt: true },
  });
  return Response.json({ messages });
});

export const POST = auth(async (request, context: RouteContext<"/api/conversations/[id]/messages">) => {
  const member = requireMember(request.auth?.user, "Sign in to send Messages.");
  if (member instanceof Response) return member;
  const { id } = await context.params;
  const conversation = await findMemberConversation(id, member.id, member.collegeId);
  if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
  if (conversation.listing.status !== ListingStatus.AVAILABLE && conversation.listing.status !== ListingStatus.RESERVED) {
    return Response.json({ error: "This Listing is no longer active." }, { status: 400 });
  }
  if (await isConversationBlocked(id, member.id)) return Response.json({ error: "Messaging is unavailable for this conversation." }, { status: 403 });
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
});

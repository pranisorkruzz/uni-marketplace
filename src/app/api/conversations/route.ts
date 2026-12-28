import { auth } from "@/auth";
import { after } from "next/server";
import { ListingStatus } from "@/generated/prisma/client";
import { requireActiveMember } from "@/lib/member-access";
import { createConversationMessage } from "@/lib/conversation-message";
import { prisma } from "@/lib/prisma";
import { flagMessageForReview } from "@/lib/conversation-safety";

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
  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [{ buyerId: member.id }, { sellerId: member.id }],
      buyer: { status: "ACTIVE", role: "MEMBER", collegeId: member.collegeId },
      seller: { status: "ACTIVE", role: "MEMBER", collegeId: member.collegeId },
      listing: { collegeId: member.collegeId, status: { not: ListingStatus.REMOVED } },
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      listing: { select: { id: true, title: true, photos: true } },
      buyerId: true,
      buyer: { select: { id: true, name: true } },
      seller: { select: { id: true, name: true } },
      messages: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { body: true, createdAt: true } },
    },
  });
  return Response.json({ conversations: conversations.map(({ buyerId, buyer, seller, messages, ...conversation }) => ({
    ...conversation,
    otherParticipant: buyerId === member.id ? seller : buyer,
    latestMessage: messages[0] ?? null,
  })) });
});

export const POST = auth(async (request) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to message about a Listing.");
  if (member instanceof Response) return member;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter a Listing and Message." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("listingId" in body) || typeof body.listingId !== "string" || !("message" in body) || typeof body.message !== "string") return Response.json({ error: "Enter a Listing and Message." }, { status: 400 });
  const messageText = body.message.trim();
  if (!messageText || messageText.length > 2000) return Response.json({ error: "Messages must be between 1 and 2,000 characters." }, { status: 400 });
  const listing = await prisma.listing.findFirst({
    where: { id: body.listingId, collegeId: member.collegeId, status: { in: [ListingStatus.AVAILABLE, ListingStatus.RESERVED] }, seller: { role: "MEMBER", status: "ACTIVE", collegeId: member.collegeId } },
    select: { id: true, sellerId: true },
  });
  if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
  if (listing.sellerId === member.id) return Response.json({ error: "You cannot start a Conversation on your own Listing." }, { status: 400 });
  const blocked = await prisma.userBlock.findFirst({ where: { OR: [{ blockerId: member.id, blockedId: listing.sellerId }, { blockerId: listing.sellerId, blockedId: member.id }] }, select: { id: true } });
  if (blocked) return Response.json({ error: "Messaging is unavailable for this conversation." }, { status: 403 });
  try {
    const conversation = await prisma.conversation.upsert({
      where: { listingId_buyerId: { listingId: listing.id, buyerId: member.id } },
      create: { listingId: listing.id, buyerId: member.id, sellerId: listing.sellerId },
      update: {},
      select: { id: true },
    });
    const message = await createConversationMessage(conversation.id, member.id, messageText);
    scheduleAfter(() => flagMessageForReview(conversation.id, message.id, member.id, messageText).catch((error) => console.error("Message safety classification failed.", error)));
    return Response.json({ conversation, message }, { status: 201 });
  } catch (error) {
    console.error("Failed to start Conversation:", error);
    return Response.json({ error: "Message could not be sent." }, { status: 500 });
  }
});

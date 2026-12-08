import { auth } from "@/auth";
import { ListingStatus } from "@/generated/prisma/client";
import { isActiveMember, requireMember } from "@/lib/member-access";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to view your Conversations.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
  const conversations = await prisma.conversation.findMany({
    where: { OR: [{ buyerId: member.id }, { sellerId: member.id }], listing: { collegeId: member.collegeId } },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      listing: { select: { id: true, title: true, photos: true } },
      buyerId: true,
      buyer: { select: { id: true, name: true, status: true } },
      seller: { select: { id: true, name: true, status: true } },
      messages: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { body: true, createdAt: true } },
    },
  });
  return Response.json({ conversations: conversations.filter((item) => item.buyer.status === "ACTIVE" && item.seller.status === "ACTIVE").map(({ buyerId, buyer, seller, messages, ...conversation }) => ({
    ...conversation,
    otherParticipant: buyerId === member.id ? seller : buyer,
    latestMessage: messages[0] ?? null,
  })) });
});

export const POST = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to message about a Listing.");
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) return Response.json({ error: "Member access is required." }, { status: 403 });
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
  const conversation = await prisma.conversation.upsert({
    where: { listingId_buyerId: { listingId: listing.id, buyerId: member.id } },
    create: { listingId: listing.id, buyerId: member.id, sellerId: listing.sellerId },
    update: {},
    select: { id: true },
  });
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({ data: { conversationId: conversation.id, senderId: member.id, body: messageText } });
    await tx.conversation.update({ where: { id: conversation.id }, data: { updatedAt: created.createdAt } });
    return created;
  });
  return Response.json({ conversation, message }, { status: 201 });
});

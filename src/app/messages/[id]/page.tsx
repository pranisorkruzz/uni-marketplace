import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { findMemberConversation } from "@/lib/conversation-access";
import { prisma } from "@/lib/prisma";
import { ConversationThread } from "@/components/conversation-thread";
import { ConversationInbox } from "@/components/conversation-inbox";
import type { ConversationDetails, ConversationMessage } from "@/lib/conversation-types";

export default async function ConversationPage({ params }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  const [conversation, messages] = await Promise.all([
    findMemberConversation(id, session.user.id, session.user.collegeId),
    prisma.message.findMany({
      where: { conversationId: id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, body: true, senderId: true, createdAt: true },
    }),
  ]);
  if (!conversation) redirect("/messages");
  const initialDetails: ConversationDetails = {
    listing: { id: conversation.listing.id, title: conversation.listing.title },
    otherParticipant: conversation.buyerId === session.user.id ? conversation.seller : conversation.buyer,
    currentMemberId: session.user.id,
  };
  const initialMessages: ConversationMessage[] = messages.map(({ createdAt, ...message }) => ({ ...message, createdAt: createdAt.toISOString() }));
  return <ConversationInbox activeConversationId={id}><ConversationThread key={id} conversationId={id} initialDetails={initialDetails} initialMessages={initialMessages} /></ConversationInbox>;
}

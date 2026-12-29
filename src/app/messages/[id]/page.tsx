import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { findMemberConversationWithMessages, listMemberConversations } from "@/lib/db/queries/conversations";
import { ConversationThread } from "@/components/conversation-thread";
import { ConversationInbox } from "@/components/conversation-inbox";
import { isActiveMember } from "@/lib/member-access";
import type { ConversationDetails, ConversationMessage } from "@/lib/conversation-types";

export default async function ConversationPage({ params }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  if (!await isActiveMember(session.user.id, session.user.collegeId, session.user.validatedAt)) redirect("/login");
  const [data, conversations] = await Promise.all([
    findMemberConversationWithMessages(id, session.user.id, session.user.collegeId),
    listMemberConversations(session.user.id, session.user.collegeId),
  ]);
  if (!data) redirect("/messages");
  const { conversation, messages } = data;
  const initialDetails: ConversationDetails = {
    listing: { id: conversation.listing.id, title: conversation.listing.title },
    otherParticipant: conversation.buyerId === session.user.id ? conversation.seller : conversation.buyer,
    currentMemberId: session.user.id,
  };
  const initialMessages: ConversationMessage[] = messages.map(({ createdAt, ...message }) => ({
    ...message,
    createdAt: typeof createdAt === "string" ? createdAt : createdAt.toISOString(),
  }));
  const initialConversations = conversations.map((item) => ({
    ...item,
    latestMessage: item.latestMessage
      ? { ...item.latestMessage, createdAt: item.latestMessage.createdAt.toISOString() }
      : null,
  }));
  return (
    <ConversationInbox activeConversationId={id} initialConversations={initialConversations}>
      <ConversationThread key={id} conversationId={id} initialDetails={initialDetails} initialMessages={initialMessages} />
    </ConversationInbox>
  );
}

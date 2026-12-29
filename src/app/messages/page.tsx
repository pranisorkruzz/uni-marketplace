import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ConversationInbox } from "@/components/conversation-inbox";
import { listMemberConversations } from "@/lib/db/queries/conversations";
import { isActiveMember } from "@/lib/member-access";

export default async function MessagesPage() {
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  if (!await isActiveMember(session.user.id, session.user.collegeId, session.user.validatedAt)) redirect("/login");
  const conversations = (await listMemberConversations(session.user.id, session.user.collegeId)).map((conversation) => ({
    ...conversation,
    latestMessage: conversation.latestMessage
      ? { ...conversation.latestMessage, createdAt: conversation.latestMessage.createdAt.toISOString() }
      : null,
  }));
  return <ConversationInbox initialConversations={conversations} />;
}

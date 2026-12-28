import { classifyMessageSafety, detectMessageSafetyConcern } from "@/lib/cloudflare-ai";
import {
  findConversationParticipants,
  findRecentMessagesForSafety,
  flagMessageAndConversation,
  isBlockedBetween,
  reportConversation as reportConversationQuery,
} from "@/lib/db/queries/conversations";

export async function isConversationBlocked(conversationId: string, memberId: string) {
  const conversation = await findConversationParticipants(conversationId);
  if (!conversation) return true;
  const otherId = conversation.buyerId === memberId ? conversation.sellerId : conversation.buyerId;
  return isBlockedBetween(memberId, otherId);
}

export async function flagMessageForReview(conversationId: string, messageId: string, senderId: string, body: string) {
  const context = await findRecentMessagesForSafety(conversationId, messageId);
  const aiClassification = await classifyMessageSafety(body, context);
  const classification = (aiClassification && aiClassification.category !== "NONE" ? aiClassification : null) ?? detectMessageSafetyConcern(body);
  if (!classification) return;
  await flagMessageAndConversation({
    conversationId,
    messageId,
    senderId,
    category: classification.category,
    reason: classification.reason,
  });
}

export async function reportConversation(conversationId: string, reporterId: string, reason: string) {
  await reportConversationQuery(conversationId, reporterId, reason);
}

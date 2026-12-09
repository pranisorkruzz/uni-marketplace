import { ConversationSafetyStatus } from "@/generated/prisma/client";
import { detectMessageSafetyConcern, summarizeConversationById } from "@/lib/cloudflare-ai";
import { prisma } from "@/lib/prisma";

export async function isConversationBlocked(conversationId: string, memberId: string) {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { buyerId: true, sellerId: true } });
  if (!conversation) return true;
  const otherId = conversation.buyerId === memberId ? conversation.sellerId : conversation.buyerId;
  return (await prisma.userBlock.findFirst({ where: { OR: [{ blockerId: memberId, blockedId: otherId }, { blockerId: otherId, blockedId: memberId }] }, select: { id: true } })) !== null;
}

export async function flagMessageForReview(conversationId: string, senderId: string, body: string) {
  const reason = detectMessageSafetyConcern(body);
  if (!reason) return;
  const updated = await prisma.conversation.updateMany({ where: { id: conversationId, safetyStatus: { in: [ConversationSafetyStatus.NONE, ConversationSafetyStatus.DISMISSED] } }, data: { safetyStatus: ConversationSafetyStatus.FLAGGED, safetyReason: reason, safetyUpdatedAt: new Date(), safetyReporterId: senderId } });
  if (!updated.count) return;
  void summarizeConversationById(conversationId).then(async (summary) => {
    if (summary) await prisma.conversation.updateMany({ where: { id: conversationId, safetyStatus: ConversationSafetyStatus.FLAGGED }, data: { safetySummary: summary } });
  }).catch((error) => console.error("Conversation safety summary failed.", error));
}

export async function reportConversation(conversationId: string, reporterId: string, reason: string) {
  await prisma.conversation.update({ where: { id: conversationId }, data: { safetyStatus: ConversationSafetyStatus.REPORTED, safetyReason: reason.slice(0, 300) || "Reported by a participant", safetyUpdatedAt: new Date(), safetyReporterId: reporterId } });
  const summary = await summarizeConversationById(conversationId);
  if (summary) await prisma.conversation.updateMany({ where: { id: conversationId, safetyStatus: ConversationSafetyStatus.REPORTED }, data: { safetySummary: summary } });
}

import { ConversationSafetyStatus, MessageSafetyCategory } from "@/generated/prisma/client";
import { classifyMessageSafety, detectMessageSafetyConcern } from "@/lib/cloudflare-ai";
import { prisma } from "@/lib/prisma";

export async function isConversationBlocked(conversationId: string, memberId: string) {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { buyerId: true, sellerId: true } });
  if (!conversation) return true;
  const otherId = conversation.buyerId === memberId ? conversation.sellerId : conversation.buyerId;
  return (await prisma.userBlock.findFirst({ where: { OR: [{ blockerId: memberId, blockedId: otherId }, { blockerId: otherId, blockedId: memberId }] }, select: { id: true } })) !== null;
}

export async function flagMessageForReview(conversationId: string, messageId: string, senderId: string, body: string) {
  const messages = await prisma.message.findMany({ where: { conversationId, id: { not: messageId } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 5, select: { body: true, sender: { select: { name: true } } } });
  const context = messages.reverse().map(({ body: messageBody, sender }) => ({ sender: sender.name, body: messageBody }));
  const aiClassification = await classifyMessageSafety(body, context);
  const classification = (aiClassification && aiClassification.category !== "NONE" ? aiClassification : null) ?? detectMessageSafetyConcern(body);
  if (!classification) return;
  await prisma.$transaction(async (tx) => {
    await tx.message.update({ where: { id: messageId }, data: { safetyCategory: classification.category, safetyReason: classification.reason, safetyDismissedAt: null } });
    await tx.conversation.updateMany({
      where: { id: conversationId, safetyStatus: { in: [ConversationSafetyStatus.NONE, ConversationSafetyStatus.DISMISSED] } },
      data: { safetyStatus: ConversationSafetyStatus.FLAGGED, safetyReason: classification.reason, safetyUpdatedAt: new Date(), safetyReporterId: senderId },
    });
  });
}

export async function reportConversation(conversationId: string, reporterId: string, reason: string) {
  await prisma.$transaction(async (tx) => {
    const latest = await tx.message.findFirst({ where: { conversationId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } });
    if (latest) await tx.message.update({ where: { id: latest.id }, data: { safetyCategory: MessageSafetyCategory.USER_REPORTED, safetyReason: reason.slice(0, 300) || "Reported by a participant", safetyDismissedAt: null } });
    await tx.conversation.update({ where: { id: conversationId }, data: { safetyStatus: ConversationSafetyStatus.REPORTED, safetyReason: reason.slice(0, 300) || "Reported by a participant", safetyUpdatedAt: new Date(), safetyReporterId: reporterId } });
  });
}

import { prisma } from "@/lib/prisma";

export function createConversationMessage(conversationId: string, senderId: string, body: string) {
  return prisma.$transaction(async (tx) => {
    const message = await tx.message.create({ data: { conversationId, senderId, body } });
    await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: message.createdAt } });
    return message;
  });
}

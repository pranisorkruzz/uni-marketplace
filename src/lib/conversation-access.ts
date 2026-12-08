import { prisma } from "@/lib/prisma";

export async function findMemberConversation(id: string, memberId: string, collegeId: string) {
  return prisma.conversation.findFirst({
    where: {
      id,
      OR: [{ buyerId: memberId }, { sellerId: memberId }],
      buyer: { status: "ACTIVE", role: "MEMBER", collegeId },
      seller: { status: "ACTIVE", role: "MEMBER", collegeId },
      listing: { collegeId },
    },
    select: { id: true, buyerId: true, sellerId: true },
  });
}

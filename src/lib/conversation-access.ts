import { prisma } from "@/lib/prisma";
import { ListingStatus } from "@/generated/prisma/client";

export async function findMemberConversation(id: string, memberId: string, collegeId: string) {
  return prisma.conversation.findFirst({
    where: {
      id,
      OR: [{ buyerId: memberId }, { sellerId: memberId }],
      buyer: { status: "ACTIVE", role: "MEMBER", collegeId, college: { status: "ACTIVE" } },
      seller: { status: "ACTIVE", role: "MEMBER", collegeId, college: { status: "ACTIVE" } },
      listing: { collegeId, status: { not: ListingStatus.REMOVED } },
    },
    select: {
      id: true,
      buyerId: true,
      buyer: { select: { id: true, name: true } },
      seller: { select: { id: true, name: true } },
      listing: { select: { id: true, title: true, status: true } },
    },
  });
}

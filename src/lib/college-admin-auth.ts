import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";

export async function isActiveCollegeAdmin(session: Session | null | undefined): Promise<boolean> {
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return false;

  const admin = await prisma.user.findFirst({
    where: {
      id: session.user.id,
      role: "COLLEGE_ADMIN",
      status: "ACTIVE",
      collegeId: session.user.collegeId,
      college: { status: "ACTIVE" },
    },
    select: { id: true },
  });

  return admin !== null;
}

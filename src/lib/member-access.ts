import { prisma } from "@/lib/prisma";

type MemberIdentity = { id: string; role?: string; collegeId?: string | null };

export function requireMember(user: MemberIdentity | undefined, signInMessage: string) {
  if (!user) return Response.json({ error: signInMessage }, { status: 401 });
  if (user.role !== "MEMBER" || !user.collegeId) {
    return Response.json({ error: "Member access is required." }, { status: 403 });
  }
  return { id: user.id, collegeId: user.collegeId };
}

export async function isActiveMember(id: string, collegeId: string): Promise<boolean> {
  const member = await prisma.user.findFirst({
    where: { id, role: "MEMBER", status: "ACTIVE", collegeId, college: { status: "ACTIVE" } },
    select: { id: true },
  });
  return member !== null;
}

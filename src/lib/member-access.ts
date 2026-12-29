import type { Session } from "next-auth";
import { isActiveCollegeAdminInCollege, isActiveMemberInCollege } from "@/lib/db/queries/users";

type MemberIdentity = { id: string; role?: string; collegeId?: string | null };

export function requireMember(user: MemberIdentity | undefined, signInMessage: string) {
  if (!user) return Response.json({ error: signInMessage }, { status: 401 });
  if (user.role !== "MEMBER" || !user.collegeId) {
    return Response.json({ error: "Member access is required." }, { status: 403 });
  }
  return { id: user.id, collegeId: user.collegeId };
}

export async function isActiveMember(id: string, collegeId: string): Promise<boolean> {
  return isActiveMemberInCollege(id, collegeId);
}

export async function requireActiveMember(user: MemberIdentity | undefined, signInMessage: string) {
  const member = requireMember(user, signInMessage);
  if (member instanceof Response) return member;
  if (!await isActiveMember(member.id, member.collegeId)) {
    return Response.json({ error: "Member access is required." }, { status: 403 });
  }
  return member;
}

export async function isActiveCollegeAdmin(session: Session | null | undefined): Promise<boolean> {
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return false;
  return isActiveCollegeAdminInCollege(session.user.id, session.user.collegeId);
}

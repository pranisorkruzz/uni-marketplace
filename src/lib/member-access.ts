type MemberIdentity = { id: string; role?: string; collegeId?: string | null };

export function requireMember(user: MemberIdentity | undefined, signInMessage: string) {
  if (!user) return Response.json({ error: signInMessage }, { status: 401 });
  if (user.role !== "MEMBER" || !user.collegeId) {
    return Response.json({ error: "Member access is required." }, { status: 403 });
  }
  return { id: user.id, collegeId: user.collegeId };
}

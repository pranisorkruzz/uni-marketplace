import type { Session } from "next-auth";
import { isActiveCollegeAdminInCollege } from "@/lib/db/queries/users";

export async function isActiveCollegeAdmin(session: Session | null | undefined): Promise<boolean> {
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return false;
  return isActiveCollegeAdminInCollege(session.user.id, session.user.collegeId);
}

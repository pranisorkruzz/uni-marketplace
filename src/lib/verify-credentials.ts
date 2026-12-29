import { compare } from "bcryptjs";
import { findUserWithCollegeByEmail, type UserWithCollegeRow } from "@/lib/db/queries/users";

const dummyPasswordHash = "$2b$10$C6UzMDM.H6dfI/f/IKcEe.4GQf7Tq2gW2s2P7BjyUgj.bGzMl9S5e";

export async function verifyCredentials(email: string, password: string): Promise<UserWithCollegeRow | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) return null;
  const user = await findUserWithCollegeByEmail(normalizedEmail);
  const passwordMatches = await compare(password, user?.passwordHash ?? dummyPasswordHash);
  if (!user || !passwordMatches) return null;
  return user;
}

export function hasActiveCredentialsAccount(user: UserWithCollegeRow) {
  if (user.status !== "ACTIVE") return false;
  if ((user.role === "COLLEGE_ADMIN" || user.role === "MEMBER") && user.collegeStatus !== "ACTIVE") return false;
  return user.role === "COLLEGE_ADMIN" || user.role === "PLATFORM_ADMIN" || user.role === "MEMBER";
}

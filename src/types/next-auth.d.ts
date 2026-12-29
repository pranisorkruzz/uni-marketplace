import type { DefaultSession } from "next-auth";
import type { UserRole } from "@/types/db";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & { id: string; role: UserRole; collegeId: string | null; validatedAt?: number };
  }
  interface User {
    role: UserRole;
    collegeId: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: UserRole;
    collegeId?: string | null;
    validatedAt?: number;
  }
}

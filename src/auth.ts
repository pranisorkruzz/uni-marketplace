import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/generated/prisma/client";

const dummyPasswordHash = "$2b$10$C6UzMDM.H6dfI/f/IKcEe.4GQf7Tq2gW2s2P7BjyUgj.bGzMl9S5e";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = typeof credentials.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";
        if (!email || !password) return null;

        const user = await prisma.user.findUnique({
          where: { email },
          select: {
            id: true, name: true, email: true, passwordHash: true, role: true, status: true, collegeId: true,
            college: { select: { status: true } },
          },
        });
        const passwordMatches = await compare(password, user?.passwordHash ?? dummyPasswordHash);
        if (!user || !passwordMatches || user.status !== "ACTIVE") return null;
        if ((user.role === "COLLEGE_ADMIN" || user.role === "MEMBER") && user.college?.status !== "ACTIVE") return null;
        if (user.role !== "COLLEGE_ADMIN" && user.role !== "PLATFORM_ADMIN" && user.role !== "MEMBER") return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          collegeId: user.collegeId,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
        token.collegeId = user.collegeId;
      } else if (token.sub) {
        const role = token.role;
        const validRole = role === "PLATFORM_ADMIN" || role === "COLLEGE_ADMIN" || role === "MEMBER";
        const currentUser = validRole ? await prisma.user.findFirst({
          where: {
            id: token.sub,
            role,
            status: "ACTIVE",
            collegeId: token.collegeId ?? null,
            ...(role === "COLLEGE_ADMIN" || role === "MEMBER" ? { college: { status: "ACTIVE" } } : {}),
          },
          select: { id: true },
        }) : null;

        if (!currentUser) {
          token.sub = undefined;
          token.role = undefined;
          token.collegeId = null;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role as UserRole;
        session.user.collegeId = typeof token.collegeId === "string" ? token.collegeId : null;
      }
      return session;
    },
  },
});

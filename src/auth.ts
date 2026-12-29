import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { isCurrentSessionUserValid } from "@/lib/db/queries/users";
import { hasActiveCredentialsAccount, verifyCredentials } from "@/lib/verify-credentials";
import type { UserRole } from "@/types/db";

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
        const email = typeof credentials.email === "string" ? credentials.email : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";
        if (!email || !password) return null;
        const user = await verifyCredentials(email, password);
        if (!user || !hasActiveCredentialsAccount(user)) return null;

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
        const currentUser = validRole
          ? await isCurrentSessionUserValid(token.sub, role, typeof token.collegeId === "string" ? token.collegeId : null)
          : false;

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

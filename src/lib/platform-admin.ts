import { auth } from "@/auth";

export async function isPlatformAdmin() {
  const session = await auth();
  return session?.user.role === "PLATFORM_ADMIN";
}

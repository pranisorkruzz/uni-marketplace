import "dotenv/config";
import { hash } from "bcryptjs";
import { UserRole, UserStatus } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/prisma";

async function main() {
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  const name = process.env.PLATFORM_ADMIN_NAME?.trim() || "Platform Admin";
  if (!email || !password || password.length < 12) {
    throw new Error("Set PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_PASSWORD with at least 12 characters.");
  }
  await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash: await hash(password, 12), role: UserRole.PLATFORM_ADMIN, status: UserStatus.ACTIVE, collegeId: null },
    create: { name, email, passwordHash: await hash(password, 12), role: UserRole.PLATFORM_ADMIN, status: UserStatus.ACTIVE },
  });
}

main().finally(async () => prisma.$disconnect());

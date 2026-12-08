import { auth } from "@/auth";
import { UserStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const members = await prisma.user.findMany({
    where: { role: "MEMBER" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, name: true, email: true, status: true, statusReason: true,
      studentId: true, departmentBatch: true, createdAt: true,
      college: { select: { id: true, name: true, slug: true, status: true } },
    },
  });
  return Response.json({ members });
});

export const PATCH = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Choose a Member and an action." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("memberId" in body) || typeof body.memberId !== "string" || !("action" in body) || (body.action !== "SUSPEND" && body.action !== "REMOVE")) {
    return Response.json({ error: "Choose a Member and an action." }, { status: 400 });
  }
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  const status = body.action === "SUSPEND" ? UserStatus.SUSPENDED : UserStatus.REMOVED;
  const updated = await prisma.user.updateMany({
    where: {
      id: body.memberId,
      role: "MEMBER",
      status: body.action === "SUSPEND" ? { in: [UserStatus.PENDING, UserStatus.ACTIVE, UserStatus.REJECTED, UserStatus.SUSPENDED] } : { not: UserStatus.REMOVED },
    },
    data: { status, statusReason: reason || null },
  });
  if (!updated.count) return Response.json({ error: "Member not found or their status has changed." }, { status: 404 });
  return Response.json({ status, statusReason: reason || null });
});

import { auth } from "@/auth";
import { CollegeStatus, UserStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const colleges = await prisma.college.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true, name: true, slug: true, city: true, status: true, statusReason: true, createdAt: true,
      admins: { where: { role: "COLLEGE_ADMIN" }, select: { name: true, email: true, status: true } },
    },
  });
  return Response.json({ colleges });
});

export const PATCH = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("collegeId" in body) || !("action" in body)) {
    return Response.json({ error: "Choose a College and an action." }, { status: 400 });
  }
  const { collegeId, action } = body;
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (typeof collegeId !== "string" || !["APPROVE", "REJECT", "SUSPEND"].includes(String(action))) {
    return Response.json({ error: "Choose a valid action." }, { status: 400 });
  }
  const status = action === "APPROVE" ? CollegeStatus.ACTIVE : action === "REJECT" ? CollegeStatus.REJECTED : CollegeStatus.SUSPENDED;

  try {
    await prisma.$transaction(async (tx) => {
      const college = await tx.college.findUnique({ where: { id: collegeId }, select: { id: true } });
      if (!college) throw new Error("NOT_FOUND");
      await tx.college.update({ where: { id: collegeId }, data: { status, statusReason: reason || null } });
      await tx.user.updateMany({
        where: { collegeId, role: "COLLEGE_ADMIN" },
        data: {
          status: status === CollegeStatus.ACTIVE ? UserStatus.ACTIVE
            : status === CollegeStatus.REJECTED ? UserStatus.REJECTED : UserStatus.SUSPENDED,
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return Response.json({ error: "College not found." }, { status: 404 });
    throw error;
  }
  return Response.json({ status, statusReason: reason || null });
});

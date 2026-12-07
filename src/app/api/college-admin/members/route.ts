import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const GET = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  const validAdmin = await prisma.user.findFirst({ where: { id: session.user.id, role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: session.user.collegeId, college: { status: "ACTIVE" } }, select: { id: true } });
  if (!validAdmin) return Response.json({ error: "Forbidden." }, { status: 403 });
  const members = await prisma.user.findMany({ where: { collegeId: session.user.collegeId, role: "MEMBER", status: { in: ["PENDING", "ACTIVE"] } }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, status: true, statusReason: true, studentId: true, departmentBatch: true, createdAt: true } });
  return Response.json({ members });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  const validAdmin = await prisma.user.findFirst({ where: { id: session.user.id, role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: session.user.collegeId, college: { status: "ACTIVE" } }, select: { id: true } });
  if (!validAdmin) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("memberId" in body) || !("action" in body) || typeof body.memberId !== "string") return Response.json({ error: "Choose a Member and action." }, { status: 400 });
  const action = body.action;
  if (!(["APPROVE", "REJECT", "SUSPEND"] as unknown[]).includes(action)) return Response.json({ error: "Choose a valid action." }, { status: 400 });
  const targetStatuses = action === "APPROVE" ? ["PENDING"] : action === "REJECT" ? ["PENDING"] : ["ACTIVE"];
  const status = action === "APPROVE" ? "ACTIVE" : action === "REJECT" ? "REJECTED" : "SUSPENDED";
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  const updated = await prisma.user.updateMany({ where: { id: body.memberId, role: "MEMBER", collegeId: session.user.collegeId, status: { in: targetStatuses as ("PENDING" | "ACTIVE")[] } }, data: { status, statusReason: status === "REJECTED" || status === "SUSPENDED" ? reason || null : null } });
  if (!updated.count) return Response.json({ error: "Member not found or their status has changed." }, { status: 404 });
  return Response.json({ status, statusReason: reason || null });
});

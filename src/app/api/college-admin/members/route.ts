import { auth } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/member-access";
import { listCollegeMembers, updateCollegeMemberStatus } from "@/lib/db/queries/admin";
import type { UserStatus } from "@/types/db";

export const GET = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const members = await listCollegeMembers(session.user.collegeId);
  return Response.json({ members });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  if (!await isActiveCollegeAdmin(session, { force: true })) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("memberId" in body) || !("action" in body) || typeof body.memberId !== "string") return Response.json({ error: "Choose a Member and action." }, { status: 400 });
  const action = body.action;
  if (!(["APPROVE", "REJECT", "SUSPEND"] as unknown[]).includes(action)) return Response.json({ error: "Choose a valid action." }, { status: 400 });
  const targetStatuses: UserStatus[] = action === "APPROVE" ? ["PENDING"] : action === "REJECT" ? ["PENDING"] : ["ACTIVE"];
  const status: UserStatus = action === "APPROVE" ? "ACTIVE" : action === "REJECT" ? "REJECTED" : "SUSPENDED";
  const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  const updated = await updateCollegeMemberStatus({
    id: body.memberId,
    collegeId: session.user.collegeId,
    fromStatuses: targetStatuses,
    status,
    statusReason: status === "REJECTED" || status === "SUSPENDED" ? reason || null : null,
  });
  if (!updated) return Response.json({ error: "Member not found or their status has changed." }, { status: 404 });
  return Response.json({ status, statusReason: reason || null });
});

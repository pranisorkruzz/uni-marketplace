import { auth } from "@/auth";
import { listCollegesWithAdmins, updateCollegeAndAdminStatuses } from "@/lib/db/queries/colleges";
import type { CollegeStatus } from "@/types/db";

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const colleges = await listCollegesWithAdmins();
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
  const status: CollegeStatus = action === "APPROVE" ? "ACTIVE" : action === "REJECT" ? "REJECTED" : "SUSPENDED";

  const updated = await updateCollegeAndAdminStatuses(collegeId, status, reason || null);
  if (!updated) return Response.json({ error: "College not found." }, { status: 404 });
  return Response.json({ status, statusReason: reason || null });
});

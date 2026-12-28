import { auth } from "@/auth";
import { listPlatformMembers, updatePlatformMemberStatus } from "@/lib/db/queries/admin";
import type { UserStatus } from "@/types/db";

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  const members = await listPlatformMembers();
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
  const status: UserStatus = body.action === "SUSPEND" ? "SUSPENDED" : "REMOVED";
  const updated = await updatePlatformMemberStatus(body.memberId, status, reason || null);
  if (!updated) return Response.json({ error: "Member not found or their status has changed." }, { status: 404 });
  return Response.json({ status, statusReason: reason || null });
});

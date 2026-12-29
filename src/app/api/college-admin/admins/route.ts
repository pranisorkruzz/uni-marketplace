import { hash } from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/member-access";
import { createCollegeAdmin, listCollegeAdmins } from "@/lib/db/queries/admin";
import { isUniqueViolation } from "@/lib/db/errors";

const schema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(10).max(128) });

export const GET = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const admins = await listCollegeAdmins(session.user.collegeId);
  return Response.json({ admins });
});

export const POST = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  if (!await isActiveCollegeAdmin(session, { force: true })) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter the admin details." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Check the name, email, and password." }, { status: 400 });
  const { password, ...details } = parsed.data;
  try {
    const newAdmin = await createCollegeAdmin({
      ...details,
      passwordHash: await hash(password, 10),
      collegeId: session.user.collegeId,
    });
    return Response.json({ admin: newAdmin }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) return Response.json({ error: "This email is already in use." }, { status: 409 });
    throw error;
  }
});

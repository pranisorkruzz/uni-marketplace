import { hash } from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(10).max(128) });

export const GET = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const admins = await prisma.user.findMany({
    where: { collegeId: session.user.collegeId, role: "COLLEGE_ADMIN", status: { in: ["ACTIVE", "PENDING"] } },
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, status: true, createdAt: true },
  });
  return Response.json({ admins });
});

export const POST = auth(async (request) => {
  const session = request.auth;
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) return Response.json({ error: "Forbidden." }, { status: 403 });
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter the admin details." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Check the name, email, and password." }, { status: 400 });
  const { password, ...details } = parsed.data;
  try {
    const newAdmin = await prisma.user.create({ data: { ...details, passwordHash: await hash(password, 10), role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: session.user.collegeId }, select: { id: true, name: true, email: true } });
    return Response.json({ admin: newAdmin }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ error: "This email is already in use." }, { status: 409 });
    throw error;
  }
});

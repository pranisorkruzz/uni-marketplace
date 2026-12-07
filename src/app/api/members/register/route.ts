import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(128),
  collegeId: z.string().min(1),
  studentId: z.string().trim().min(1).max(80),
  departmentBatch: z.string().trim().min(1).max(120),
});

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Enter all required details." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Check your details and try again.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
  const data = parsed.data;
  const college = await prisma.college.findFirst({ where: { id: data.collegeId, status: "ACTIVE" }, select: { id: true } });
  if (!college) return Response.json({ error: "Choose an active College." }, { status: 400 });
  try {
    const user = await prisma.user.create({ data: {
      name: data.name, email: data.email, passwordHash: await hash(data.password, 10),
      role: "MEMBER", status: "PENDING", collegeId: college.id,
      studentId: data.studentId, departmentBatch: data.departmentBatch,
    }, select: { id: true, status: true } });
    return Response.json({ member: user }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return Response.json({ error: "An account with this email or Student ID already exists." }, { status: 409 });
    }
    console.error("Member registration failed", error);
    return Response.json({ error: "We couldn't save your request. Please try again." }, { status: 500 });
  }
}

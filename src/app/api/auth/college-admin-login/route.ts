import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Enter your email and password." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || !("email" in body) || !("password" in body)) {
    return Response.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return Response.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      passwordHash: true,
      role: true,
      status: true,
      college: { select: { name: true, status: true } },
    },
  });

  if (!user || user.role !== "COLLEGE_ADMIN" || !(await compare(password, user.passwordHash))) {
    return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  if (user.college.status === "REJECTED" || user.status === "REJECTED") {
    return Response.json({ status: "REJECTED", collegeName: user.college.name }, { status: 403 });
  }

  if (user.college.status === "PENDING" || user.status === "PENDING") {
    return Response.json({ status: "PENDING", collegeName: user.college.name }, { status: 403 });
  }

  if (user.college.status !== "ACTIVE" || user.status !== "ACTIVE") {
    return Response.json({ error: "This account cannot sign in right now." }, { status: 403 });
  }

  return Response.json({ error: "Sign-in is not available yet." }, { status: 501 });
}

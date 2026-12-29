import { createLoginTicket } from "@/lib/login-ticket";
import { verifyCredentials } from "@/lib/verify-credentials";
import type { UserWithCollegeRow } from "@/lib/db/queries/users";

const activeTicket = (row: UserWithCollegeRow) => createLoginTicket({
  id: row.id,
  name: row.name,
  email: row.email,
  role: row.role,
  collegeId: row.collegeId,
});

const invalidCredentials = () =>
  Response.json({ error: "Email or password is incorrect." }, { status: 401 });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Enter your email and password." },
      { status: 400 },
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    !("email" in body) ||
    !("password" in body)
  ) {
    return Response.json(
      { error: "Enter your email and password." },
      { status: 400 },
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password)
    return Response.json(
      { error: "Enter your email and password." },
      { status: 400 },
    );

  let row;
  try {
    row = await verifyCredentials(email, password);
  } catch (error) {
    console.error("Login status check failed", error);
    return Response.json(
      { error: "Login is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
  if (!row) return invalidCredentials();
  const user = {
    role: row.role,
    status: row.status,
    statusReason: row.statusReason,
    college: row.collegeId ? {
      id: row.collegeId,
      name: row.collegeName ?? "",
      status: row.collegeStatus ?? "PENDING",
      statusReason: row.collegeStatusReason,
    } : null,
  };

  if (user.role === "PLATFORM_ADMIN" && user.status === "ACTIVE") {
    return Response.json({ role: user.role, status: user.status, ticket: activeTicket(row) });
  }
  if (user.role === "MEMBER" && user.college) {
    if (user.status !== "ACTIVE")
      return Response.json(
        { role: user.role, status: user.status, reason: user.statusReason },
        { status: 403 },
      );
    if (user.college.status !== "ACTIVE")
      return Response.json(
        {
          role: user.role,
          status: user.college.status,
          collegeName: user.college.name,
          reason: user.college.statusReason,
        },
        { status: 403 },
      );
    return Response.json({ role: user.role, status: "ACTIVE", ticket: activeTicket(row) });
  }
  if (user.role !== "COLLEGE_ADMIN" || !user.college)
    return invalidCredentials();

  const status =
    user.college.status !== "ACTIVE" ? user.college.status : user.status;
  if (status !== "ACTIVE") {
    return Response.json(
      {
        status,
        collegeName: user.college.name,
        reason: status === "REJECTED" ? user.college.statusReason : undefined,
      },
      { status: 403 },
    );
  }

  return Response.json({ role: user.role, status: "ACTIVE", ticket: activeTicket(row) });
}

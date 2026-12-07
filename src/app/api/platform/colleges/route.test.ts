import { hash } from "bcryptjs";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handlers } from "@/auth";
import { prisma } from "@/lib/prisma";
import { GET, PATCH } from "./route";
import { POST as checkCollegeAdminLogin } from "@/app/api/auth/college-admin-login/route";

const runId = randomUUID().slice(0, 8);
const password = "test-password-for-platform-approval";
const platformEmail = `platform-${runId}@example.test`;
const collegeAdminEmails = ["approval", "rejection", "suspension", "unauthorized"]
  .map((prefix) => `${prefix}-${runId}@example.test`);
const collegeSlugs = ["approval", "rejection", "suspension", "unauthorized"]
  .map((prefix) => `${prefix}-${runId}`);
const collegeIds: string[] = [];
let platformSession = "";
let collegeAdminSession = "";

async function createCredentialsSession(email: string, role: "PLATFORM_ADMIN" | "COLLEGE_ADMIN") {
  const csrfResponse = await handlers.GET(new NextRequest("http://localhost:3000/api/auth/csrf"));
  const { csrfToken } = await csrfResponse.json() as { csrfToken: string };
  const csrfCookie = csrfResponse.headers.getSetCookie()
    .find((cookie) => cookie.startsWith("authjs.csrf-token="))
    ?.split(";", 1)[0];
  if (!csrfCookie) throw new Error("Auth.js did not issue a CSRF cookie.");

  const callbackResponse = await handlers.POST(new NextRequest("http://localhost:3000/api/auth/callback/credentials", {
    method: "POST",
    headers: { cookie: csrfCookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      csrfToken,
      email,
      password,
      callbackUrl: "http://localhost:3000/platform-admin",
      json: "true",
    }),
  }));
  const sessionCookies = callbackResponse.headers.getSetCookie()
    .filter((cookie) => /^(?:__Secure-)?authjs\.session-token(?:\.|=)/.test(cookie))
    .map((cookie) => cookie.split(";", 1)[0]);
  if (sessionCookies.length === 0) {
    throw new Error(`Auth.js did not issue a session cookie (status ${callbackResponse.status}).`);
  }
  const sessionCookie = sessionCookies.join("; ");
  const sessionResponse = await handlers.GET(new NextRequest("http://localhost:3000/api/auth/session", {
    headers: { cookie: sessionCookie },
  }));
  const session = await sessionResponse.json();
  if (session.user?.email !== email || session.user?.role !== role) {
    throw new Error(`Auth.js did not issue the expected ${role} session.`);
  }
  return sessionCookie;
}

async function collegeAdminLogin(email: string) {
  return checkCollegeAdminLogin(new Request("http://localhost/api/auth/college-admin-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  }));
}

const routeContext: Parameters<typeof GET>[1] = { params: Promise.resolve({}) };
async function requireResponse(response: Response | void | Promise<Response | void>) {
  const result = await response;
  if (!result) throw new Error("Platform Admin route returned no response.");
  return result;
}
const getQueue = (request: NextRequest) => requireResponse(GET(request, routeContext));
const updateQueue = (request: NextRequest) => requireResponse(PATCH(request, routeContext));

describe("Platform Admin College API authorization", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) {
      throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    }
    const passwordHash = await hash(password, 10);
    await prisma.user.create({
      data: {
        name: "Platform Admin Test",
        email: platformEmail,
        passwordHash,
        role: "PLATFORM_ADMIN",
        status: "ACTIVE",
      },
    });

    for (let index = 0; index < collegeSlugs.length; index += 1) {
      const status = index === 3 ? "ACTIVE" : "PENDING";
      const college = await prisma.college.create({
        data: {
          name: `Approval Test ${collegeSlugs[index]}`,
          slug: collegeSlugs[index],
          city: "Kathmandu",
          status,
          admins: {
            create: {
              name: "College Admin Test",
              email: collegeAdminEmails[index],
              passwordHash,
              role: "COLLEGE_ADMIN",
              status,
            },
          },
        },
      });
      collegeIds[index] = college.id;
    }

    platformSession = await createCredentialsSession(platformEmail, "PLATFORM_ADMIN");
    collegeAdminSession = await createCredentialsSession(collegeAdminEmails[3], "COLLEGE_ADMIN");
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [platformEmail, ...collegeAdminEmails] } } });
    await prisma.college.deleteMany({ where: { slug: { in: collegeSlugs } } });
    await prisma.$disconnect();
  });

  it("denies an unsigned request to the approval queue", async () => {
    const response = await getQueue(new NextRequest("http://localhost/api/platform/colleges"));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden." });
  });

  it("denies College Admins access to Platform Admin operations", async () => {
    const headers = { cookie: collegeAdminSession, "x-forwarded-proto": "http" };
    const getResponse = await getQueue(new NextRequest("http://localhost/api/platform/colleges", { headers }));
    const patchResponse = await updateQueue(new NextRequest("http://localhost/api/platform/colleges", {
      method: "PATCH",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ collegeId: "not-their-college", action: "APPROVE" }),
    }));

    expect(getResponse.status).toBe(403);
    expect(patchResponse.status).toBe(403);
  });

  it("lets a Platform Admin approve, reject, and suspend Colleges with the expected login outcomes", async () => {
    const headers = { cookie: platformSession, "x-forwarded-proto": "http" };
    const queueResponse = await getQueue(new NextRequest("http://localhost/api/platform/colleges", { headers }));
    const queue = await queueResponse.json();
    expect(queueResponse.status).toBe(200);
    expect(queue.colleges.some((college: { slug: string }) => college.slug === collegeSlugs[0])).toBe(true);

    const pendingLogin = await collegeAdminLogin(collegeAdminEmails[0]);
    expect(pendingLogin.status).toBe(403);
    expect(await pendingLogin.json()).toMatchObject({ status: "PENDING" });

    const approveResponse = await updateQueue(new NextRequest("http://localhost/api/platform/colleges", {
      method: "PATCH", headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ collegeId: collegeIds[0], action: "APPROVE" }),
    }));
    expect(approveResponse.status).toBe(200);
    expect((await collegeAdminLogin(collegeAdminEmails[0])).status).toBe(200);
    await createCredentialsSession(collegeAdminEmails[0], "COLLEGE_ADMIN");

    const rejectResponse = await updateQueue(new NextRequest("http://localhost/api/platform/colleges", {
      method: "PATCH", headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ collegeId: collegeIds[1], action: "REJECT", reason: "Please submit proof of registration." }),
    }));
    expect(rejectResponse.status).toBe(200);
    const rejectedLogin = await collegeAdminLogin(collegeAdminEmails[1]);
    expect(rejectedLogin.status).toBe(403);
    expect(await rejectedLogin.json()).toMatchObject({ status: "REJECTED", reason: "Please submit proof of registration." });

    const suspendResponse = await updateQueue(new NextRequest("http://localhost/api/platform/colleges", {
      method: "PATCH", headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ collegeId: collegeIds[2], action: "SUSPEND" }),
    }));
    expect(suspendResponse.status).toBe(200);
    const suspendedLogin = await collegeAdminLogin(collegeAdminEmails[2]);
    expect(suspendedLogin.status).toBe(403);
    expect(await suspendedLogin.json()).toMatchObject({ status: "SUSPENDED" });

    const finalQueueResponse = await getQueue(new NextRequest("http://localhost/api/platform/colleges", { headers }));
    const finalQueue = await finalQueueResponse.json();
    const statuses = Object.fromEntries(finalQueue.colleges
      .filter((college: { slug: string }) => collegeSlugs.includes(college.slug))
      .map((college: { slug: string; status: string }) => [college.slug, college.status]));
    expect(statuses).toEqual({
      [collegeSlugs[0]]: "ACTIVE",
      [collegeSlugs[1]]: "REJECTED",
      [collegeSlugs[2]]: "SUSPENDED",
      [collegeSlugs[3]]: "ACTIVE",
    });
  });
});

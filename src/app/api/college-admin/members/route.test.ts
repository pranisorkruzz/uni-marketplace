import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }) => unknown) => async (request: Request) => handler(Object.assign(request, { auth: sessionState.current })) }));

import { GET, PATCH } from "./route";
import { POST as checkLogin } from "../../auth/login-status/route";
import { POST as addAdmin } from "../admins/route";
import { closeDb, query } from "@/lib/db";
import { createCollege, createUser } from "@/test/fixtures";
import { POST as registerMember } from "../../members/register/route";
import { GET as listActiveColleges } from "../../colleges/active/route";

const runId = randomUUID().slice(0, 8);
let collegeA: { id: string; slug: string };
let collegeB: { id: string; slug: string };
let adminA: { id: string; email: string };
let adminB: { id: string };
const cleanupCollegeIds: string[] = [];
const emails: string[] = [];

function request(body?: unknown) { return new Request("http://localhost/api/college-admin/members", { method: body ? "PATCH" : "GET", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); }
const context = { params: Promise.resolve({}) };
const get = (req: Request) => GET(req as never, context) as Promise<Response>;
const patchMember = (req: Request) => PATCH(req as never, context) as Promise<Response>;
const postAdmin = (req: Request) => addAdmin(req as never, context) as Promise<Response>;
async function findUserByEmail(email: string) {
  const result = await query<{ id: string; email: string; status: string; statusReason: string | null; role: string; collegeId: string | null; studentId: string | null }>(
    `SELECT "id", "email", "status", "statusReason", "role", "collegeId", "studentId" FROM "User" WHERE "email" = $1`,
    [email],
  );
  if (!result.rows[0]) throw new Error(`User ${email} not found`);
  return result.rows[0];
}
async function signup(collegeId: string, tag: string) {
  const email = `${tag}-${runId}@example.edu.np`; emails.push(email);
  const response = await registerMember(new Request("http://localhost/api/members/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: `Member ${tag}`, email, password: "secure-member-password", collegeId, studentId: `student-${tag}-${runId}`, departmentBatch: "Computing / 2026" }) }));
  expect(response.status).toBe(201);
  return findUserByEmail(email);
}
async function login(email: string) { return checkLogin(new Request("http://localhost/api/auth/login-status", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "secure-member-password" }) })); }

describe("College Admin Member API with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    for (const [tag, name] of [["a", "North College"], ["b", "South College"]] as const) {
      const slug = `${tag}-${runId}`;
      const college = await createCollege({ name, slug, city: "Kathmandu" });
      cleanupCollegeIds.push(college.id);
      const admin = await createUser({ name: `Admin ${tag}`, email: `admin-${tag}-${runId}@example.edu.np`, passwordHash: await hash("secure-admin-password", 4), role: "COLLEGE_ADMIN", collegeId: college.id });
      emails.push(admin.email);
      if (tag === "a") { collegeA = { id: college.id, slug: college.slug }; adminA = { id: admin.id, email: admin.email }; } else { collegeB = { id: college.id, slug: college.slug }; adminB = { id: admin.id }; }
    }
  });
  beforeEach(() => { sessionState.current = { user: { id: adminA.id, role: "COLLEGE_ADMIN", collegeId: collegeA.id } }; });
  afterAll(async () => { await query(`DELETE FROM "User" WHERE "email" = ANY($1::text[])`, [emails]); await query(`DELETE FROM "College" WHERE "id" = ANY($1::text[])`, [cleanupCollegeIds]); await closeDb(); });

  it("lists only this College's pending and active Members", async () => {
    const own = await signup(collegeA.id, "own");
    const foreign = await signup(collegeB.id, "foreign");
    await query(`UPDATE "User" SET "status" = 'ACTIVE' WHERE "id" = $1`, [foreign.id]);
    const response = await get(request());
    const payload = await response.json();
    expect(payload.members.map((member: { id: string }) => member.id)).toContain(own.id);
    expect(payload.members.map((member: { id: string }) => member.id)).not.toContain(foreign.id);
  });

  it("supports approve, reject with reason, and suspend transitions", async () => {
    const toApprove = await signup(collegeA.id, "approve");
    expect((await login(toApprove.email)).status).toBe(403);
    expect((await (await login(toApprove.email)).json()).status).toBe("PENDING");
    expect((await patchMember(request({ memberId: toApprove.id, action: "APPROVE" }))).status).toBe(200);
    expect((await findUserByEmail(toApprove.email)).status).toBe("ACTIVE");
    expect((await login(toApprove.email)).status).toBe(200);
    const toReject = await signup(collegeA.id, "reject");
    await patchMember(request({ memberId: toReject.id, action: "REJECT", reason: "Could not verify Student ID" }));
    expect(await findUserByEmail(toReject.email)).toMatchObject({ status: "REJECTED", statusReason: "Could not verify Student ID" });
    expect(await (await login(toReject.email)).json()).toMatchObject({ status: "REJECTED", reason: "Could not verify Student ID" });
    await patchMember(request({ memberId: toApprove.id, action: "SUSPEND", reason: "Policy violation" }));
    expect(await findUserByEmail(toApprove.email)).toMatchObject({ status: "SUSPENDED", statusReason: "Policy violation" });
    expect(await (await login(toApprove.email)).json()).toMatchObject({ status: "SUSPENDED", reason: "Policy violation" });
    const collegeGatedMember = await signup(collegeA.id, "college-gated");
    await query(`UPDATE "User" SET "status" = 'ACTIVE' WHERE "id" = $1`, [collegeGatedMember.id]);
    await query(`UPDATE "College" SET "status" = 'SUSPENDED', "statusReason" = 'College review' WHERE "id" = $1`, [collegeA.id]);
    const collegeGateResponse = await login(collegeGatedMember.email);
    expect(collegeGateResponse.status).toBe(403);
    expect(await collegeGateResponse.json()).toMatchObject({ status: "SUSPENDED", reason: "College review", collegeName: "North College" });
    await query(`UPDATE "College" SET "status" = 'ACTIVE', "statusReason" = NULL WHERE "id" = $1`, [collegeA.id]);
  });

  it("does not let a College Admin act on another College's Member", async () => {
    sessionState.current = { user: { id: adminB.id, role: "COLLEGE_ADMIN", collegeId: collegeB.id } };
    const outsider = await signup(collegeA.id, "isolated");
    const outsiderActive = await signup(collegeA.id, "isolated-active");
    await query(`UPDATE "User" SET "status" = 'ACTIVE' WHERE "id" = $1`, [outsiderActive.id]);
    for (const action of ["APPROVE", "REJECT"] as const) expect((await patchMember(request({ memberId: outsider.id, action }))).status).toBe(404);
    expect((await patchMember(request({ memberId: outsiderActive.id, action: "SUSPEND" }))).status).toBe(404);
    expect((await findUserByEmail(outsider.email)).status).toBe("PENDING");
    expect((await findUserByEmail(outsiderActive.email)).status).toBe("ACTIVE");
  });

  it("adds another active College Admin within the signed-in College", async () => {
    const email = `additional-${runId}@example.edu.np`; emails.push(email);
    const response = await postAdmin(new Request("http://localhost/api/college-admin/admins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Additional Admin", email, password: "secure-additional-password" }) }));
    expect(response.status).toBe(201);
    expect(await findUserByEmail(email)).toMatchObject({ role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: collegeA.id });
  });

  it("returns only active Colleges for Member signup", async () => {
    const inactiveCollege = await createCollege({ name: "Pending College", slug: `pending-${runId}`, city: "Pokhara", status: "PENDING" });
    cleanupCollegeIds.push(inactiveCollege.id);

    const response = await listActiveColleges();
    const payload = await response.json();
    const ids = payload.colleges.map((college: { id: string }) => college.id);
    expect(ids).toContain(collegeA.id);
    expect(ids).not.toContain(inactiveCollege.id);
  });

  it("rejects Member registration for an inactive College", async () => {
    const inactiveCollege = await createCollege({ name: "Rejected College", slug: `rejected-${runId}`, city: "Pokhara", status: "REJECTED" });
    cleanupCollegeIds.push(inactiveCollege.id);

    const response = await registerMember(new Request("http://localhost/api/members/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Inactive Member", email: `inactive-${runId}@example.edu.np`, password: "secure-member-password", collegeId: inactiveCollege.id, studentId: `inactive-${runId}`, departmentBatch: "Computing / 2026" }) }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "Choose an active College." });
  });

  it("rejects creating a College Admin for duplicate email or a non-admin caller", async () => {
    const duplicateResponse = await postAdmin(new Request("http://localhost/api/college-admin/admins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Duplicate Admin", email: adminA.email, password: "secure-additional-password" }) }));
    expect(duplicateResponse.status).toBe(409);

    sessionState.current = { user: { id: adminA.id, role: "MEMBER", collegeId: collegeA.id } };
    const forbiddenResponse = await postAdmin(new Request("http://localhost/api/college-admin/admins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Unauthorized Admin", email: `unauthorized-${runId}@example.edu.np`, password: "secure-additional-password" }) }));
    expect(forbiddenResponse.status).toBe(403);
  });

  it("tells removed Members their email or Student ID was removed by admins on re-signup", async () => {
    const created = await signup(collegeA.id, "removed");
    await query(`UPDATE "User" SET "status" = 'REMOVED' WHERE "id" = $1`, [created.id]);

    const emailRetry = await registerMember(new Request("http://localhost/api/members/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Removed Member",
        email: created.email,
        password: "secure-member-password",
        collegeId: collegeA.id,
        studentId: `new-student-${runId}`,
        departmentBatch: "Computing / 2026",
      }),
    }));
    expect(emailRetry.status).toBe(403);
    expect(await emailRetry.json()).toMatchObject({ error: "This email has been removed by the admins." });

    const studentIdRetry = await registerMember(new Request("http://localhost/api/members/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Removed Member",
        email: `fresh-${runId}@example.edu.np`,
        password: "secure-member-password",
        collegeId: collegeA.id,
        studentId: created.studentId,
        departmentBatch: "Computing / 2026",
      }),
    }));
    expect(studentIdRetry.status).toBe(403);
    expect(await studentIdRetry.json()).toMatchObject({ error: "This Student ID has been removed by the admins." });
  });
});

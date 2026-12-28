import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { POST } from "./route";
import { closeDb, query } from "@/lib/db";

const runId = randomUUID().slice(0, 8);
const registeredSlugs: string[] = [];
const adminEmails: string[] = [];

function registration(overrides: Record<string, unknown> = {}) {
  return {
    collegeName: "Himalayan Institute",
    slug: `himalayan-${runId}`,
    city: "Kathmandu",
    adminName: "Aarav Shrestha",
    adminEmail: `aarav-${runId}@example.edu.np`,
    password: "a-secure-campus-password",
    ...overrides,
  };
}

async function submit(body: unknown) {
  return POST(new Request("http://localhost/api/colleges/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

describe("college registration route with PostgreSQL", () => {
  beforeAll(() => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) {
      throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    }
  });

  afterAll(async () => {
    await query(`DELETE FROM "User" WHERE "email" = ANY($1::text[])`, [adminEmails]);
    await query(`DELETE FROM "College" WHERE "slug" = ANY($1::text[])`, [registeredSlugs]);
    await closeDb();
  });

  it("persists a pending College and its pending initial College Admin", async () => {
    const input = registration({ slug: `persist-${runId}`, adminEmail: `persist-${runId}@example.edu.np` });
    registeredSlugs.push(input.slug);
    adminEmails.push(input.adminEmail);

    const response = await submit(input);
    const payload = await response.json();
    const collegeResult = await query<{
      id: string;
      name: string;
      slug: string;
      city: string;
      status: string;
      admins: Array<{ name: string; email: string; role: string; status: string; passwordHash: string }>;
    }>(
      `SELECT c."id", c."name", c."slug", c."city", c."status",
              COALESCE(json_agg(json_build_object('name', u."name", 'email', u."email", 'role', u."role", 'status', u."status", 'passwordHash', u."passwordHash")) FILTER (WHERE u."id" IS NOT NULL), '[]'::json) AS "admins"
       FROM "College" c
       LEFT JOIN "User" u ON u."collegeId" = c."id"
       WHERE c."slug" = $1
       GROUP BY c."id"`,
      [input.slug],
    );
    const college = collegeResult.rows[0] ?? null;

    expect(response.status).toBe(201);
    expect(payload.status).toBe("PENDING");
    expect(payload.college.name).toBe(input.collegeName);
    expect(college).toMatchObject({
      name: input.collegeName,
      slug: input.slug,
      city: input.city,
      status: "PENDING",
      admins: [{ name: input.adminName, email: input.adminEmail, role: "COLLEGE_ADMIN", status: "PENDING" }],
    });
    expect(college?.admins[0].passwordHash).not.toBe(input.password);
  });

  it("rejects a duplicate College slug without adding another admin", async () => {
    const existing = registration({ slug: `duplicate-slug-${runId}`, adminEmail: `slug-owner-${runId}@example.edu.np` });
    registeredSlugs.push(existing.slug);
    adminEmails.push(existing.adminEmail);
    expect((await submit(existing)).status).toBe(201);

    const response = await submit(registration({ slug: existing.slug, adminEmail: `slug-other-${runId}@example.edu.np` }));
    const adminCountResult = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS "count" FROM "User" u JOIN "College" c ON c."id" = u."collegeId" WHERE c."slug" = $1`,
      [existing.slug],
    );
    const adminCount = adminCountResult.rows[0].count;

    expect(response.status).toBe(409);
    expect((await response.json()).field).toBe("slug");
    expect(adminCount).toBe(1);
  });

  it("rejects a duplicate College Admin email without creating a College", async () => {
    const existing = registration({ slug: `duplicate-email-${runId}`, adminEmail: `shared-${runId}@example.edu.np` });
    registeredSlugs.push(existing.slug);
    adminEmails.push(existing.adminEmail);
    expect((await submit(existing)).status).toBe(201);

    const attemptedSlug = `new-college-${runId}`;
    registeredSlugs.push(attemptedSlug);
    const response = await submit(registration({ slug: attemptedSlug, adminEmail: existing.adminEmail }));
    const collegeResult = await query(`SELECT "id" FROM "College" WHERE "slug" = $1`, [attemptedSlug]);
    const college = collegeResult.rows[0] ?? null;

    expect(response.status).toBe(409);
    expect((await response.json()).field).toBe("adminEmail");
    expect(college).toBeNull();
  });
});

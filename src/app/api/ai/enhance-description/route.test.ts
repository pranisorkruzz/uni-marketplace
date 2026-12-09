import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const sessionState = vi.hoisted(() => ({ current: null as { user: { id: string; role: string; collegeId: string | null } } | null }));
vi.mock("@/auth", () => ({ auth: (handler: (request: Request & { auth?: typeof sessionState.current }, ...args: unknown[]) => unknown) => async (request: Request, ...args: unknown[]) => handler(Object.assign(request, { auth: sessionState.current }), ...args) }));
vi.mock("@/lib/cloudflare-ai", () => ({ enhanceListingDescription: async (_title: string, _category: string, draft: string) => `Clear version: ${draft}` }));

import { POST } from "./route";
import { prisma } from "@/lib/prisma";

const runId = randomUUID().slice(0, 8);
let collegeId: string;
let memberId: string;
const invoke = (body: unknown) => POST(new Request("http://localhost/api/ai/enhance-description", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) as never, {} as never) as Promise<Response>;

describe("AI description enhancement route with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes("campus_marketplace_test")) throw new Error("Tests require DATABASE_URL to point to campus_marketplace_test.");
    const college = await prisma.college.create({ data: { name: `AI ${runId}`, slug: `ai-${runId}`, city: "Kathmandu", status: "ACTIVE" } });
    collegeId = college.id;
    const member = await prisma.user.create({ data: { name: "Test Member", email: `ai-${runId}@example.edu.np`, passwordHash: "unused", role: "MEMBER", status: "ACTIVE", collegeId } });
    memberId = member.id;
  });
  beforeEach(() => { sessionState.current = { user: { id: memberId, role: "MEMBER", collegeId } }; });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: memberId } });
    await prisma.college.deleteMany({ where: { id: collegeId } });
    await prisma.$disconnect();
  });

  it("enhances a draft and enforces five uses per member per day", async () => {
    for (let use = 1; use <= 5; use++) {
      const response = await invoke({ title: "Desk lamp", category: "Home", description: "Lamp works and has a few scratches." });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ description: "Clear version: Lamp works and has a few scratches.", remainingToday: 5 - use });
    }
    const limited = await invoke({ title: "Desk lamp", category: "Home", description: "Another short draft." });
    expect(limited.status).toBe(429);
  });
});

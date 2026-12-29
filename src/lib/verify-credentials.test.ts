import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUser: vi.fn(), compare: vi.fn() }));
vi.mock("bcryptjs", () => ({ compare: mocks.compare }));
vi.mock("@/lib/db/queries/users", () => ({ findUserWithCollegeByEmail: mocks.findUser }));

import { hasActiveCredentialsAccount, verifyCredentials } from "./verify-credentials";
import type { UserWithCollegeRow } from "@/lib/db/queries/users";

const row = (overrides: Partial<UserWithCollegeRow> = {}): UserWithCollegeRow => ({
  id: "user", name: "Test", email: "test@example.com", passwordHash: "hash", role: "MEMBER", status: "ACTIVE", statusReason: null,
  collegeId: "college", collegeName: "College", collegeStatus: "ACTIVE", collegeStatusReason: null, ...overrides,
});

describe("verifyCredentials", () => {
  beforeEach(() => { mocks.findUser.mockReset(); mocks.compare.mockReset(); mocks.compare.mockResolvedValue(true); });
  it("normalizes email and rejects an invalid password", async () => {
    mocks.findUser.mockResolvedValue(row()); mocks.compare.mockResolvedValue(false);
    await expect(verifyCredentials(" Test@Example.com ", "wrong")).resolves.toBeNull();
    expect(mocks.findUser).toHaveBeenCalledWith("test@example.com");
    expect(mocks.compare).toHaveBeenCalledWith("wrong", "hash");
  });
  it("uses the dummy bcrypt hash for an unknown account", async () => {
    mocks.findUser.mockResolvedValue(null);
    await expect(verifyCredentials("missing@example.com", "guess")).resolves.toBeNull();
    expect(mocks.compare).toHaveBeenCalledWith("guess", expect.stringMatching(/^\$2b\$10\$/));
  });
  it.each([
    ["inactive Member", row({ status: "SUSPENDED" }), false],
    ["inactive College", row({ collegeStatus: "PENDING" }), false],
    ["Platform Admin", row({ role: "PLATFORM_ADMIN", collegeId: null, collegeStatus: null }), true],
    ["College Admin", row({ role: "COLLEGE_ADMIN" }), true],
    ["Member", row(), true],
  ])("returns active-account eligibility for %s", async (_label, user, active) => {
    mocks.findUser.mockResolvedValue(user); mocks.compare.mockResolvedValue(true);
    const verified = await verifyCredentials("test@example.com", "password");
    expect(verified).toEqual(user);
    expect(hasActiveCredentialsAccount(verified!)).toBe(active);
  });
});

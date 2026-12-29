import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getCollegeById: vi.fn(),
  loadBrowseData: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db/queries/colleges", () => ({ getCollegeById: mocks.getCollegeById }));
vi.mock("@/lib/listing-browse-loader", () => ({ loadBrowseData: mocks.loadBrowseData }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...props }, children),
}));
vi.mock("@/components/site-wordmark", () => ({ SiteWordmark: () => createElement("span", null, "Campus Market") }));
vi.mock("@/components/listing-browser", () => ({
  ListingBrowser: (props: { initialCategories?: unknown; initialListings?: unknown }) =>
    createElement("div", {
      "data-categories": props.initialCategories ? "provided" : "missing",
      "data-listings": props.initialListings ? "provided" : "missing",
    }),
}));

import BrowsePage from "./page";

const activeCollege = (name = "Hetauda City College") => ({ name, status: "ACTIVE" });
const renderPage = async () => renderToStaticMarkup(await BrowsePage());

describe("BrowsePage market kicker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue(null);
    mocks.getCollegeById.mockResolvedValue(activeCollege());
    mocks.loadBrowseData.mockResolvedValue({ data: { categories: [{ id: "category" }], listings: [{ id: "listing" }] } });
  });

  it("shows the active Member's College and keeps initial browse data", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "member-1", role: "MEMBER", collegeId: "college-1" } });

    const markup = await renderPage();

    expect(markup).toContain("Hetauda City College Market");
    expect(markup).not.toContain("YOUR COLLEGE MARKET");
    expect(markup).toContain('data-categories="provided"');
    expect(markup).toContain('data-listings="provided"');
    expect(mocks.getCollegeById).toHaveBeenCalledWith("college-1");
    expect(mocks.loadBrowseData).toHaveBeenCalledOnce();
  });

  it("shows the active College Admin's College without loading browse data", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "admin-1", role: "COLLEGE_ADMIN", collegeId: "college-1" } });
    mocks.getCollegeById.mockResolvedValue(activeCollege("  Hetauda City College  "));

    const markup = await renderPage();

    expect(markup).toContain("Hetauda City College Market");
    expect(mocks.getCollegeById).toHaveBeenCalledWith("college-1");
    expect(mocks.loadBrowseData).not.toHaveBeenCalled();
  });

  it.each([
    ["logged-out visitor", null],
    ["Platform Admin", { user: { id: "platform-1", role: "PLATFORM_ADMIN", collegeId: null } }],
  ])("uses the fallback for a %s without querying a College", async (_description, session) => {
    mocks.auth.mockResolvedValue(session);

    const markup = await renderPage();

    expect(markup).toContain("YOUR COLLEGE MARKET");
    expect(mocks.getCollegeById).not.toHaveBeenCalled();
    expect(mocks.loadBrowseData).not.toHaveBeenCalled();
  });

  it.each([
    ["missing College", null],
    ["non-active College", { name: "Hetauda City College", status: "PENDING" }],
    ["blank College name", { name: "   ", status: "ACTIVE" }],
  ])("uses the fallback for a %s", async (_description, college) => {
    mocks.auth.mockResolvedValue({ user: { id: "member-1", role: "MEMBER", collegeId: "college-1" } });
    mocks.getCollegeById.mockResolvedValue(college);

    const markup = await renderPage();

    expect(markup).toContain("YOUR COLLEGE MARKET");
  });
});

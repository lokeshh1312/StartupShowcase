/**
 * @vitest-environment jsdom
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import HomePage, { HOME_LIST_LIMIT } from "@/app/page";
import * as startupServer from "@/server/startups";
import * as topTenServer from "@/server/top-ten";
import * as seoLib from "@/lib/seo";
import type { FormattedStartup } from "@/server/startups";

vi.mock("@/server/startups", () => ({
  getLeaderboard: vi.fn(),
  listMonths: vi.fn(),
  listCategories: vi.fn(),
}));

vi.mock("@/server/top-ten", () => ({
  getTopTenForMonth: vi.fn(),
  isMonthTopTenComplete: vi.fn(),
}));

vi.mock("@/lib/seo", async () => {
  const actual = await vi.importActual<typeof seoLib>("@/lib/seo");
  return {
    ...actual,
    buildItemListJsonLd: vi.fn(actual.buildItemListJsonLd),
    buildOrganizationJsonLd: vi.fn(actual.buildOrganizationJsonLd),
    buildWebSiteJsonLd: vi.fn(actual.buildWebSiteJsonLd),
  };
});

// Mock next/navigation
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  usePathname: vi.fn(() => "/"),
  useSearchParams: vi.fn(() => new URLSearchParams()),
}));

// Mock VoteButton to keep render lightweight
vi.mock("@/components/startup/vote-button", () => ({
  VoteButton: ({ startupName }: { startupName: string }) => (
    <button data-testid={`vote-btn-${startupName}`} type="button">
      Like
    </button>
  ),
}));

function createMockStartup(index: number): FormattedStartup & { rank: number; votesCount: number } {
  const rank = index + 1;
  return {
    id: `startup-${rank}`,
    name: `Startup ${rank}`,
    slug: `startup-${rank}`,
    tagline: `Tagline for startup ${rank}`,
    ideaTitle: `Idea ${rank}`,
    description: `Description for startup ${rank}`,
    fullStory: "",
    category: "EdTech",
    countryCode: "US",
    region: "Massachusetts",
    city: "Boston",
    remoteFirst: false,
    location: "Boston, Massachusetts, United States",
    stage: "MVP",
    month: "2026-11-01",
    monthLabel: "November 2026",
    websiteUrl: "",
    linkedinUrl: "",
    logoType: "upload",
    logoColor: "#2563EB",
    thumbnail: `/startups/startup-${rank}-logo.png`,
    coverImage: `/startups/startup-${rank}-thumb.png`,
    founderJson: {},
    problem: "",
    solution: "",
    keyFeaturesJson: [],
    techStackJson: [],
    traction: "",
    viewsCount: 0,
    reviewedBy: null,
    approvedAt: new Date("2026-11-01"),
    createdAt: new Date("2026-11-01"),
    updatedAt: new Date("2026-11-01"),
    ownerId: "owner-1",
    likes: 100 - rank,
    views: 0,
    votesCount: 100 - rank,
    rank,
    status: "approved",
    isSample: false,
  };
}

describe("HomePage - Show All Approved Startups", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(startupServer.listMonths).mockResolvedValue([
      { id: "2026-11-01", label: "November 2026", date: "2026-11-01", count: 25 },
    ]);

    vi.mocked(startupServer.listCategories).mockResolvedValue([
      { id: "edtech", name: "EdTech", count: 10 },
      { id: "fintech", name: "FinTech", count: 5 },
    ]);

    vi.mocked(topTenServer.getTopTenForMonth).mockResolvedValue([]);
    vi.mocked(topTenServer.isMonthTopTenComplete).mockResolvedValue(true);
  });

  it("exports HOME_LIST_LIMIT = 500", () => {
    expect(HOME_LIST_LIMIT).toBe(500);
  });

  it("fetches the leaderboard using HOME_LIST_LIMIT (500) so all approved startups are loaded", async () => {
    const mock25Startups = Array.from({ length: 25 }, (_, i) => createMockStartup(i));

    vi.mocked(startupServer.getLeaderboard).mockResolvedValue({
      items: mock25Startups,
      total: 25,
      page: 1,
      pageSize: HOME_LIST_LIMIT,
      totalPages: 1,
      month: "2026-11-01",
      monthLabel: "November 2026",
    });

    const pageElement = await HomePage({});
    render(pageElement);

    // Verify getLeaderboard was called with the activeMonth, page 1, and HOME_LIST_LIMIT (500)
    expect(startupServer.getLeaderboard).toHaveBeenCalledWith(
      "2026-11-01",
      1,
      HOME_LIST_LIMIT
    );
  });

  it("passes only the first 10 startups to buildItemListJsonLd for lightweight structured data", async () => {
    const mock25Startups = Array.from({ length: 25 }, (_, i) => createMockStartup(i));

    vi.mocked(startupServer.getLeaderboard).mockResolvedValue({
      items: mock25Startups,
      total: 25,
      page: 1,
      pageSize: HOME_LIST_LIMIT,
      totalPages: 1,
      month: "2026-11-01",
      monthLabel: "November 2026",
    });

    const pageElement = await HomePage({});
    render(pageElement);

    // Verify buildItemListJsonLd was called with exactly 10 items (slice(0, 10))
    expect(seoLib.buildItemListJsonLd).toHaveBeenCalled();
    const passedItems = vi.mocked(seoLib.buildItemListJsonLd).mock.calls[0][0];
    expect(passedItems).toHaveLength(10);
    expect(passedItems[0].name).toBe("Startup 1");
    expect(passedItems[9].name).toBe("Startup 10");
  });

  it("renders all 25 startups in the leaderboard table with correct rank numbers beyond 10", async () => {
    const mock25Startups = Array.from({ length: 25 }, (_, i) => createMockStartup(i));

    vi.mocked(startupServer.getLeaderboard).mockResolvedValue({
      items: mock25Startups,
      total: 25,
      page: 1,
      pageSize: HOME_LIST_LIMIT,
      totalPages: 1,
      month: "2026-11-01",
      monthLabel: "November 2026",
    });

    const pageElement = await HomePage({});
    render(pageElement);

    // Startup 1 (top of list) and Startup 25 (beyond top 10) should both be present in the document
    expect(screen.getAllByText(/1\. Startup 1/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/11\. Startup 11/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/25\. Startup 25/).length).toBeGreaterThan(0);
  });

  it("renders 10 placeholder cards without 'Know your place in the Top 10' heading when nothing is saved", async () => {
    vi.mocked(topTenServer.getTopTenForMonth).mockResolvedValue([]);
    vi.mocked(topTenServer.isMonthTopTenComplete).mockResolvedValue(true);
    vi.mocked(startupServer.getLeaderboard).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: HOME_LIST_LIMIT,
      totalPages: 0,
      month: "2026-11-01",
      monthLabel: "November 2026",
    });

    const ui = await HomePage({});
    render(ui);

    expect(screen.queryByText(/Know your place in the Top 10/i)).toBeNull();
    expect(
      screen.getAllByRole("group", { name: /Top 10 spot \d+: not announced yet/i })
    ).toHaveLength(10);
    expect(topTenServer.getTopTenForMonth).toHaveBeenCalledWith("2026-11-01");
  });

  it("renders h1 -> MonthSelector -> Top 10 -> #startup-list Categories, and follows ?month= param", async () => {
    vi.mocked(startupServer.listMonths).mockResolvedValue([
      { id: "2026-12-01", label: "December 2026", date: "2026-12-01", count: 5 },
      { id: "2026-11-01", label: "November 2026", date: "2026-11-01", count: 25 },
    ]);
    vi.mocked(topTenServer.getTopTenForMonth).mockResolvedValue([
      {
        rank: 1,
        slug: "medlinka",
        name: "MedLinka",
        category: "HealthTech",
        stage: "MVP",
        countryCode: "US",
        description: "Connecting clinics worldwide.",
        coverImage: "",
        thumbnail: "",
        logoType: "steth",
        logoColor: "#2563EB",
      },
    ]);
    vi.mocked(startupServer.getLeaderboard).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: HOME_LIST_LIMIT,
      totalPages: 0,
      month: "2026-11-01",
      monthLabel: "November 2026",
    });

    const ui = await HomePage({ searchParams: Promise.resolve({ month: "2026-11-01" }) });
    render(ui);

    expect(topTenServer.getTopTenForMonth).toHaveBeenCalledWith("2026-11-01");
    expect(screen.queryByText(/Know your place in the Top 10/i)).toBeNull();

    const mainHeading = screen.getByRole("heading", { name: /Showcase Your Idea\/Startup to the World/i });
    const monthSection = screen.getByRole("region", { name: "Month selection" });
    const topTenSection = screen.getByRole("region", { name: "Top 10 startups" });
    const categoriesSection = screen.getByRole("region", { name: "Categories" });

    expect(
      mainHeading.compareDocumentPosition(monthSection) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      monthSection.compareDocumentPosition(topTenSection) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      topTenSection.compareDocumentPosition(categoriesSection) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(categoriesSection.getAttribute("id")).toBe("startup-list");
    expect(screen.queryByRole("link", { name: /Explore the startups listing/i })).toBeNull();
    expect(screen.queryByText(/Explore the startups listing/i)).toBeNull();
    const selectionHeading = screen.getByRole("heading", {
      level: 2,
      name: "How top 10 selection is done",
    });
    expect(selectionHeading).toBeTruthy();
    expect(selectionHeading.closest("a")).toBeNull();

    const evalSection = selectionHeading.closest("section");
    expect(evalSection).toBeTruthy();

    const exploreHeading = screen.getByRole("heading", {
      level: 2,
      name: "Explore this month's startups",
    });
    expect(exploreHeading).toBeTruthy();
    expect(
      evalSection!.compareDocumentPosition(exploreHeading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      exploreHeading.compareDocumentPosition(categoriesSection) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("renders h1, list, categories, and 10 placeholder cards when getTopTenForMonth rejects", async () => {
    vi.mocked(topTenServer.getTopTenForMonth).mockRejectedValue(
      new Error('relation "public.monthly_top_startups" does not exist')
    );
    vi.mocked(startupServer.getLeaderboard).mockResolvedValue({
      items: [createMockStartup(0)],
      total: 1,
      page: 1,
      pageSize: HOME_LIST_LIMIT,
      totalPages: 1,
      month: "2026-11-01",
      monthLabel: "November 2026",
    });

    const ui = await HomePage({});
    render(ui);

    expect(
      screen.getByRole("heading", { name: /Showcase Your Idea\/Startup to the World/i })
    ).toBeTruthy();
    expect(screen.getAllByText(/1\. Startup 1/).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "EdTech" })).toBeTruthy();
    expect(screen.queryByText(/Know your place in the Top 10/i)).toBeNull();
    expect(
      screen.getAllByRole("group", { name: /Top 10 spot \d+: not announced yet/i })
    ).toHaveLength(10);
  });
});

/**
 * @vitest-environment jsdom
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

// --- Hoisted Mocks ---
const {
  mockGetCurrentUserProfile,
  mockRevalidatePath,
  mockDbSelectQueue,
  mockDbDeleteWhere,
  mockDbInsertValues,
  mockTxDeleteWhere,
  mockTxInsertValues,
  mockTxSelectQueue,
} = vi.hoisted(() => ({
  mockGetCurrentUserProfile: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockDbSelectQueue: [] as unknown[][],
  mockDbDeleteWhere: vi.fn(),
  mockDbInsertValues: vi.fn(),
  mockTxDeleteWhere: vi.fn(),
  mockTxInsertValues: vi.fn(),
  mockTxSelectQueue: [] as unknown[][],
}));

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUserProfile: mockGetCurrentUserProfile,
  getCurrentUser: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@/db", () => {
  const makeSelectChain = (queue: unknown[][]) => {
    const getResult = () => (queue.length > 0 ? queue.shift() : []);
    const chain: Record<string, unknown> = {
      from: () => chain,
      innerJoin: () => chain,
      where: () => chain,
      orderBy: () => chain,
      limit: () => Promise.resolve(getResult()),
      then: (
        onFulfilled: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) => Promise.resolve(getResult()).then(onFulfilled, onRejected),
    };
    return chain;
  };

  return {
    db: {
      select: () => makeSelectChain(mockDbSelectQueue),
      selectDistinct: () => makeSelectChain(mockDbSelectQueue),
      delete: () => ({ where: mockDbDeleteWhere }),
      insert: () => ({ values: mockDbInsertValues }),
      transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          select: () => makeSelectChain(mockTxSelectQueue),
          delete: () => ({ where: mockTxDeleteWhere }),
          insert: () => ({ values: mockTxInsertValues }),
        };
        return cb(tx);
      },
    },
  };
});

import {
  getPublishedTopTenMonths,
  getTopTenAdminData,
  type TopTenMonth,
} from "@/server/top-ten";
import {
  getTopTenAdminDataAction,
  setMonthlyTopStartupsAction,
} from "@/server/actions";
import { TopTenLeaderboard } from "@/components/discovery/top-ten-leaderboard";
import { AdminPanel } from "@/components/admin/admin-panel";

function makeStartupRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "medlinka",
    ownerId: "owner-1",
    status: "approved",
    isSample: false,
    name: "MedLinka",
    ideaTitle: "MedLinka Health",
    tagline: "Fallback tagline",
    description: "Connecting clinics worldwide",
    fullStory: "",
    category: "HealthTech",
    countryCode: "US",
    region: "",
    city: "",
    remoteFirst: false,
    location: "",
    stage: "MVP",
    month: "2026-11-01",
    monthLabel: "November 2026",
    websiteUrl: "",
    logoType: "steth",
    logoColor: "#2563EB",
    thumbnail: "",
    coverImage: "",
    founderJson: {},
    problem: "",
    solution: "",
    keyFeaturesJson: [],
    techStackJson: [],
    traction: "",
    viewsCount: 0,
    reviewedBy: null,
    approvedAt: new Date("2026-11-01T00:00:00Z"),
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-01T00:00:00Z"),
    sortPriority: 99, // Should NEVER leak to TopTenItem
    ...overrides,
  };
}

describe("getPublishedTopTenMonths", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockDbSelectQueue.length = 0;
    mockTxSelectQueue.length = 0;
  });

  it("orders items by rank, excludes current/future months, excludes rejected/sample startups, never returns sort_priority, and respects limit", async () => {
    const now = new Date("2026-12-15T12:00:00Z"); // prev month = 2026-11-01
    mockDbSelectQueue.push([
      // Future / current month rows (should be excluded)
      {
        topMonth: "2026-12-01",
        rank: 1,
        startup: makeStartupRow({ slug: "dec-startup" }),
      },
      {
        topMonth: "2027-01-01",
        rank: 1,
        startup: makeStartupRow({ slug: "jan-startup" }),
      },
      // Previous month (2026-11-01), out of order ranks + rejected + sample
      {
        topMonth: "2026-11-01",
        rank: 3,
        startup: makeStartupRow({ slug: "rank-3", ideaTitle: "Third" }),
      },
      {
        topMonth: "2026-11-01",
        rank: 2,
        startup: makeStartupRow({ slug: "rejected-one", status: "rejected" }),
      },
      {
        topMonth: "2026-11-01",
        rank: 4,
        startup: makeStartupRow({ slug: "sample-one", isSample: true }),
      },
      {
        topMonth: "2026-11-01",
        rank: 1,
        startup: makeStartupRow({ slug: "rank-1", ideaTitle: "First" }),
      },
      // Older months
      {
        topMonth: "2026-10-01",
        rank: 1,
        startup: makeStartupRow({ slug: "oct-1", ideaTitle: "Oct First" }),
      },
      {
        topMonth: "2026-09-01",
        rank: 1,
        startup: makeStartupRow({ slug: "sep-1", ideaTitle: "Sep First" }),
      },
    ]);

    const result = await getPublishedTopTenMonths(2, now);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("2026-11-01");
    expect(result[0].label).toBe("November 2026");
    expect(result[0].items.map((i) => [i.rank, i.slug])).toEqual([
      [1, "rank-1"],
      [3, "rank-3"], // Keeps stored rank 3, does not renumber
    ]);

    // Never returns sortPriority / sort_priority
    const firstItem = result[0].items[0] as unknown as Record<string, unknown>;
    expect(firstItem.sortPriority).toBeUndefined();
    expect(firstItem.sort_priority).toBeUndefined();

    // Limit works (September excluded because limit=2)
    expect(result[1].id).toBe("2026-10-01");
  });

  it("always includes the previous month first even when empty, followed by older published months", async () => {
    const now = new Date("2026-12-15T12:00:00Z");
    mockDbSelectQueue.push([
      {
        topMonth: "2026-10-01",
        rank: 1,
        startup: makeStartupRow({ slug: "oct-1" }),
      },
    ]);

    const resultWithOlder = await getPublishedTopTenMonths(12, now);
    expect(resultWithOlder.map((m) => m.id)).toEqual(["2026-11-01", "2026-10-01"]);
    expect(resultWithOlder[0].label).toBe("November 2026");
    expect(resultWithOlder[0].items).toEqual([]);
    expect(resultWithOlder[1].items).toHaveLength(1);

    mockDbSelectQueue.push([]);
    const emptyResult = await getPublishedTopTenMonths(12, now);
    expect(emptyResult).toEqual([
      { id: "2026-11-01", label: "November 2026", items: [] },
    ]);
  });
});

describe("Admin Top 10 Server Actions", () => {
  const adminUser = {
    user: { id: "admin-1", email: "admin@example.com" },
    profile: { id: "admin-1", role: "admin", displayName: "Admin" },
  };
  const validUuid1 = "11111111-1111-4111-8111-111111111111";
  const validUuid2 = "22222222-2222-4222-8222-222222222222";

  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockDbSelectQueue.length = 0;
    mockTxSelectQueue.length = 0;
    mockTxDeleteWhere.mockResolvedValue(undefined);
    mockTxInsertValues.mockResolvedValue(undefined);
  });

  it("getTopTenAdminDataAction rejects non-admins", async () => {
    mockGetCurrentUserProfile.mockResolvedValue({
      user: { id: "user-1" },
      profile: { role: "founder" },
    });

    const res = await getTopTenAdminDataAction("2026-11-01", false);
    expect(res).toEqual({ error: "Forbidden: Admin privileges required." });
  });

  it("getTopTenAdminData returns eligible startups and current entries", async () => {
    mockDbSelectQueue.push(
      [
        {
          id: validUuid1,
          name: "Alpha",
          ideaTitle: "Alpha AI",
          slug: "alpha-ai",
          category: "AI",
          countryCode: "us",
          month: "2026-11-01",
        },
      ],
      [{ rank: 1, startupId: validUuid1, name: "Alpha", ideaTitle: "Alpha AI", countryCode: "us" }],
      [{ month: "2026-11-01" }]
    );

    const data = await getTopTenAdminData("2026-11-01", false);
    expect(data.eligible[0]).toMatchObject({
      id: validUuid1,
      name: "Alpha AI",
      countryCode: "US",
    });
    expect(data.current).toEqual([
      { rank: 1, startupId: validUuid1, name: "Alpha AI", countryCode: "US" },
    ]);
    expect(data.publishedMonths).toEqual(["2026-11-01"]);
  });

  it("setMonthlyTopStartupsAction rejects non-admins and invalid inputs", async () => {
    mockGetCurrentUserProfile.mockResolvedValue(null);
    expect(
      await setMonthlyTopStartupsAction("2026-11-01", [])
    ).toEqual({ error: "Forbidden: Admin privileges required." });

    mockGetCurrentUserProfile.mockResolvedValue(adminUser);

    // Duplicate ranks
    const dupRank = await setMonthlyTopStartupsAction("2026-11-01", [
      { rank: 1, startupId: validUuid1 },
      { rank: 1, startupId: validUuid2 },
    ]);
    expect("error" in dupRank && dupRank.error).toBeTruthy();

    // Duplicate startups
    const dupStartup = await setMonthlyTopStartupsAction("2026-11-01", [
      { rank: 1, startupId: validUuid1 },
      { rank: 2, startupId: validUuid1 },
    ]);
    expect("error" in dupStartup && dupStartup.error).toBeTruthy();

    // Rank 0 and 11
    const rank0 = await setMonthlyTopStartupsAction("2026-11-01", [
      { rank: 0, startupId: validUuid1 },
    ]);
    expect("error" in rank0 && rank0.error).toBeTruthy();

    const rank11 = await setMonthlyTopStartupsAction("2026-11-01", [
      { rank: 11, startupId: validUuid1 },
    ]);
    expect("error" in rank11 && rank11.error).toBeTruthy();

    // > 10 entries
    const elevenEntries = Array.from({ length: 11 }, (_, i) => ({
      rank: i + 1,
      startupId: `11111111-1111-4111-8111-1111111111${String(i).padStart(2, "0")}`,
    }));
    const tooMany = await setMonthlyTopStartupsAction("2026-11-01", elevenEntries);
    expect("error" in tooMany && tooMany.error).toBeTruthy();

    // Bad month format
    const badMonth = await setMonthlyTopStartupsAction("2026-11-15", []);
    expect("error" in badMonth && badMonth.error).toBeTruthy();

    // Future month
    const futureMonth = await setMonthlyTopStartupsAction("2099-01-01", []);
    expect("error" in futureMonth && futureMonth.error).toMatch(/future/i);
  });

  it("setMonthlyTopStartupsAction rejects non-approved or sample startups", async () => {
    mockGetCurrentUserProfile.mockResolvedValue(adminUser);
    mockDbSelectQueue.push([{ role: "admin" }]);
    mockTxSelectQueue.push([{ id: validUuid1, status: "rejected", isSample: false }]);

    const res = await setMonthlyTopStartupsAction("2026-11-01", [
      { rank: 1, startupId: validUuid1 },
    ]);
    expect("error" in res && res.error).toMatch(/approved/i);
    expect(mockTxDeleteWhere).not.toHaveBeenCalled();

    // Sample startup
    mockDbSelectQueue.push([{ role: "admin" }]);
    mockTxSelectQueue.push([{ id: validUuid1, status: "approved", isSample: true }]);
    const resSample = await setMonthlyTopStartupsAction("2026-11-01", [
      { rank: 1, startupId: validUuid1 },
    ]);
    expect("error" in resSample && resSample.error).toMatch(/non-sample/i);
  });

  it("setMonthlyTopStartupsAction replaces rows atomically, clears on empty list, and writes audit_log", async () => {
    mockGetCurrentUserProfile.mockResolvedValue(adminUser);
    mockDbSelectQueue.push([{ role: "admin" }]);
    mockTxSelectQueue.push([{ id: validUuid1, status: "approved", isSample: false }]);

    const res = await setMonthlyTopStartupsAction("2026-11-01", [
      { rank: 1, startupId: validUuid1 },
    ]);
    expect(res).toEqual({ success: true });
    expect(mockTxDeleteWhere).toHaveBeenCalledTimes(1);
    expect(mockTxInsertValues).toHaveBeenCalledTimes(2); // monthly_top_startups + audit_log
    expect(mockTxInsertValues).toHaveBeenLastCalledWith(
      expect.objectContaining({
        actorId: "admin-1",
        action: "top10.set",
        targetType: "monthly_top_startups",
        targetId: "2026-11-01",
      })
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin");

    // Empty list clears
    vi.clearAllMocks();
    mockGetCurrentUserProfile.mockResolvedValue(adminUser);
    mockDbSelectQueue.push([{ role: "admin" }]);

    const clearRes = await setMonthlyTopStartupsAction("2026-11-01", []);
    expect(clearRes).toEqual({ success: true });
    expect(mockTxDeleteWhere).toHaveBeenCalledTimes(1);
    expect(mockTxInsertValues).toHaveBeenCalledTimes(1); // audit_log only
  });
});

describe("TopTenLeaderboard Component", () => {
  afterEach(() => {
    cleanup();
  });
  const makeItems = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      rank: i + 1,
      slug: `startup-${i + 1}`,
      name: `Startup ${i + 1}`,
      category: "AI",
      stage: "MVP",
      countryCode: "US",
      description: `Desc ${i + 1}`,
      coverImage: "",
      thumbnail: "",
      logoType: "cpu",
      logoColor: "#2563EB",
    }));

  it("uses centered flex wrap 4-column desktop container and quarter-width cards without lg:grid-flow-col", () => {
    const tenMonths: TopTenMonth[] = [
      { id: "2026-11-01", label: "November 2026", items: makeItems(10) },
    ];
    const { container } = render(<TopTenLeaderboard months={tenMonths} />);
    const gridContainer = container.querySelector("div.grid");
    expect(gridContainer?.className).toContain("lg:flex");
    expect(gridContainer?.className).toContain("lg:flex-wrap");
    expect(gridContainer?.className).toContain("lg:justify-center");
    expect(container.querySelector("[class*='lg:grid-flow-col']")).toBeNull();

    const cardLinks = container.querySelectorAll("a[href^='/startup/']");
    expect(cardLinks).toHaveLength(10);
    cardLinks.forEach((link) => {
      expect(link.className).toContain("lg:w-[calc((100%_-_3rem)_/_4)]");
      expect(link.className).toContain("lg:bg-transparent");
      expect(link.className).toContain("lg:border-0");
      expect(link.className).toContain("lg:p-0");
      expect(link.className).toContain("bg-white");
      expect(link.className).toContain("p-3");
    });
  });

  it("renders separate phone, tablet (with lg:hidden), and desktop big-thumbnail layouts with flag-only meta on desktop", () => {
    const monthsWithImage: TopTenMonth[] = [
      {
        id: "2026-11-01",
        label: "November 2026",
        items: [
          {
            rank: 1,
            slug: "desert-ai",
            name: "Desert AI",
            category: "Artificial Intelligence",
            stage: "Live",
            countryCode: "AE",
            description: "Building AI infrastructure in the Gulf.",
            coverImage: "/startups/desert-cover.png",
            thumbnail: "",
            logoType: "cpu",
            logoColor: "#2563EB",
          },
        ],
      },
    ];

    const { container } = render(<TopTenLeaderboard months={monthsWithImage} />);
    const cardLink = screen.getByRole("link", { name: "Rank 1: Desert AI" });

    const phoneWrapper = cardLink.querySelector("div.sm\\:hidden");
    const tabletWrapper = cardLink.querySelector("div.hidden.sm\\:flex.lg\\:hidden");
    const desktopWrapper = cardLink.querySelector("div.hidden.lg\\:block");

    expect(phoneWrapper).toBeTruthy();
    expect(tabletWrapper).toBeTruthy();
    expect(desktopWrapper).toBeTruthy();

    // Phone and tablet wrappers retain short country name ("UAE")
    expect(phoneWrapper?.textContent).toContain("UAE");
    expect(tabletWrapper?.textContent).toContain("UAE");

    // Desktop wrapper has NO rank badge on the thumbnail; it contains 2 FittedImage <img> layers, logo, name, description, category, stage, flag, and NO "UAE" text
    expect(desktopWrapper?.textContent).not.toContain("01");
    expect(desktopWrapper?.querySelectorAll("img")).toHaveLength(2);
    expect(desktopWrapper?.textContent).toContain("Desert AI");
    expect(desktopWrapper?.textContent).toContain("Building AI infrastructure in the Gulf.");
    expect(desktopWrapper?.textContent).toContain("Artificial Intelligence");
    expect(desktopWrapper?.textContent).toContain("Live");
    expect(desktopWrapper?.textContent).not.toContain("UAE");

    const flagWrapper = desktopWrapper?.querySelector("span[role='img']");
    expect(flagWrapper?.getAttribute("aria-label")).toBe("United Arab Emirates");
    expect(flagWrapper?.getAttribute("title")).toBe("United Arab Emirates");
    expect(container.querySelector("[class*='lg:grid-flow-col']")).toBeNull();
  });

  it("renders static pill for 1 month, dropdown for >1 months, swaps cards on select, links to /startup/<slug>, no like button, renders flag & short country", () => {
    const oneMonth: TopTenMonth[] = [
      { id: "2026-11-01", label: "November 2026", items: makeItems(2) },
    ];
    const { rerender } = render(<TopTenLeaderboard months={oneMonth} />);
    expect(screen.queryByRole("button", { name: /Selected Top 10 month/i })).toBeNull();
    expect(screen.getByText("November 2026")).toBeTruthy();

    const twoMonths: TopTenMonth[] = [
      { id: "2026-11-01", label: "November 2026", items: makeItems(2) },
      {
        id: "2026-10-01",
        label: "October 2026",
        items: [
          {
            rank: 1,
            slug: "oct-hero",
            name: "Oct Hero",
            category: "FinTech",
            stage: "Live",
            countryCode: "GB",
            description: "UK fintech",
            coverImage: "",
            thumbnail: "",
            logoType: "coin",
            logoColor: "#2563EB",
          },
        ],
      },
    ];
    rerender(<TopTenLeaderboard months={twoMonths} />);

    const cardLink = screen.getByRole("link", { name: "Rank 1: Startup 1" });
    expect(cardLink.getAttribute("href")).toBe("/startup/startup-1");
    expect(screen.queryByRole("button", { name: /like/i })).toBeNull();
    expect(screen.getAllByText("USA").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img", { name: "United States of America" }).length).toBeGreaterThan(0);

    const trigger = screen.getByRole("button", { name: /Selected Top 10 month/i });
    fireEvent.click(trigger);
    const octOption = screen.getByRole("option", { name: "October 2026" });
    fireEvent.click(octOption);

    expect(screen.getByRole("link", { name: "Rank 1: Oct Hero" }).getAttribute("href")).toBe(
      "/startup/oct-hero"
    );
    expect(screen.getAllByText("UK").length).toBeGreaterThan(0);
  });

  it("renders 10 non-clickable placeholder cards with '?' when nothing is saved", () => {
    const emptyMonth: TopTenMonth[] = [
      { id: "2026-11-01", label: "November 2026", items: [] },
    ];
    const { container } = render(<TopTenLeaderboard months={emptyMonth} />);

    const placeholders = screen.getAllByRole("group", {
      name: /Top 10 spot \d+: not announced yet/i,
    });
    expect(placeholders).toHaveLength(10);
    expect(container.querySelectorAll("a[href^='/startup/']")).toHaveLength(0);
    expect(container.querySelector("[class*='animate-pulse']")).toBeNull();

    placeholders.forEach((card) => {
      expect(card.textContent).toContain("?");
      expect(card.textContent).not.toContain("USA");
      expect(card.textContent).not.toContain("MVP");
      expect(card.className).toContain("lg:bg-transparent");
      expect(card.className).toContain("lg:dark:bg-transparent");
    });
  });

  it("renders 3 real cards at their saved ranks in order and 7 placeholders when 3 are saved, and 0 placeholders when all 10 are saved", () => {
    const partialItems = [
      { ...makeItems(1)[0], rank: 1, slug: "first-one", name: "First One" },
      { ...makeItems(1)[0], rank: 3, slug: "third-one", name: "Third One" },
      { ...makeItems(1)[0], rank: 7, slug: "seventh-one", name: "Seventh One" },
    ];
    const { container, rerender } = render(
      <TopTenLeaderboard
        months={[{ id: "2026-11-01", label: "November 2026", items: partialItems }]}
      />
    );

    const grid = container.querySelector("div.grid")!;
    expect(grid.children).toHaveLength(10);
    expect(grid.children[0].tagName).toBe("A");
    expect(grid.children[0].getAttribute("href")).toBe("/startup/first-one");
    expect(grid.children[1].getAttribute("aria-label")).toBe("Top 10 spot 2: not announced yet");
    expect(grid.children[2].tagName).toBe("A");
    expect(grid.children[2].getAttribute("href")).toBe("/startup/third-one");
    expect(grid.children[6].tagName).toBe("A");
    expect(grid.children[6].getAttribute("href")).toBe("/startup/seventh-one");
    expect(
      screen.getAllByRole("group", { name: /Top 10 spot \d+: not announced yet/i })
    ).toHaveLength(7);

    rerender(
      <TopTenLeaderboard
        months={[{ id: "2026-11-01", label: "November 2026", items: makeItems(10) }]}
      />
    );
    expect(
      screen.queryAllByRole("group", { name: /Top 10 spot \d+: not announced yet/i })
    ).toHaveLength(0);
    expect(container.querySelectorAll("a[href^='/startup/']")).toHaveLength(10);
  });
});

describe("AdminPanel Top 10 Tab", () => {
  afterEach(() => {
    cleanup();
  });
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockDbSelectQueue.length = 0;
    mockTxSelectQueue.length = 0;
  });

  it("renders Top 10 tab, loads data, prevents duplicate selection, and saves payload", async () => {
    mockGetCurrentUserProfile.mockResolvedValue({
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const id1 = "11111111-1111-4111-8111-111111111111";
    const id2 = "22222222-2222-4222-8222-222222222222";

    // Queue for getTopTenAdminDataAction -> getTopTenAdminData
    mockDbSelectQueue.push(
      [
        {
          id: id1,
          name: "Alpha",
          ideaTitle: "Alpha",
          slug: "alpha",
          category: "AI",
          countryCode: "US",
          month: "2026-11-01",
        },
        {
          id: id2,
          name: "Beta",
          ideaTitle: "Beta",
          slug: "beta",
          category: "FinTech",
          countryCode: "GB",
          month: "2026-11-01",
        },
      ],
      [{ rank: 1, startupId: id1, name: "Alpha", ideaTitle: "Alpha", countryCode: "US" }],
      []
    );

    const { container } = render(
      <AdminPanel
        initialPending={[]}
        initialApproved={[]}
        initialRejected={[]}
        auditLogs={[]}
        initialInvestors={[]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Top 10" }));

    await waitFor(() => {
      expect((screen.getByLabelText("#1") as HTMLSelectElement).value).toBe(id1);
    });

    // FIX 1: Ensure Top 10 tab is rendered exactly once (no duplicate IDs or buttons)
    expect(container.querySelectorAll("#top-ten-month-select").length).toBe(1);
    for (let rank = 1; rank <= 10; rank++) {
      expect(container.querySelectorAll(`#top-ten-slot-${rank}`).length).toBe(1);
    }
    expect(screen.getAllByRole("button", { name: "Save Top 10" }).length).toBe(1);
    expect(screen.getAllByRole("button", { name: "Clear this month" }).length).toBe(1);

    // Duplicate selection prevention: Alpha (id1) should be disabled in #2
    const select2 = screen.getByLabelText("#2") as HTMLSelectElement;
    const alphaInSelect2 = Array.from(select2.options).find((o) => o.value === id1);
    expect(alphaInSelect2?.disabled).toBe(true);

    // Choose Beta (id2) in #2 and Save
    fireEvent.change(select2, { target: { value: id2 } });

    // Queue for setMonthlyTopStartupsAction
    mockDbSelectQueue.push([{ role: "admin" }]);
    mockTxSelectQueue.push([
      { id: id1, status: "approved", isSample: false },
      { id: id2, status: "approved", isSample: false },
    ]);
    mockTxDeleteWhere.mockResolvedValue(undefined);
    mockTxInsertValues.mockResolvedValue(undefined);

    const saveButtons = screen.getAllByRole("button", { name: "Save Top 10" });
    fireEvent.click(saveButtons[0]);

    await waitFor(() => {
      expect(
        screen.getAllByText(/The home page shows the previous month's Top 10/i)
          .length
      ).toBeGreaterThan(0);
    });

    expect(mockTxInsertValues).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ rank: 1, startupId: id1 }),
        expect.objectContaining({ rank: 2, startupId: id2 }),
      ])
    );
  });

  it("shows a saved startup from another month with '(other month)' suffix and preserves it when saving", async () => {
    mockGetCurrentUserProfile.mockResolvedValue({
      user: { id: "admin-1" },
      profile: { role: "admin" },
    });

    const eligibleId = "11111111-1111-4111-8111-111111111111";
    const otherMonthId = "33333333-3333-4333-8333-333333333333";

    mockDbSelectQueue.push(
      [
        {
          id: eligibleId,
          name: "Alpha",
          ideaTitle: "Alpha",
          slug: "alpha",
          category: "AI",
          countryCode: "US",
          month: "2026-11-01",
        },
      ],
      [
        {
          rank: 1,
          startupId: otherMonthId,
          name: "Gamma",
          ideaTitle: "Gamma Labs",
          countryCode: "GB",
        },
      ],
      ["2026-11-01"]
    );

    render(
      <AdminPanel
        initialPending={[]}
        initialApproved={[]}
        initialRejected={[]}
        auditLogs={[]}
        initialInvestors={[]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Top 10" }));

    await waitFor(() => {
      expect((screen.getByLabelText("#1") as HTMLSelectElement).value).toBe(otherMonthId);
    });

    const select1 = screen.getByLabelText("#1") as HTMLSelectElement;
    const selectedOption = select1.selectedOptions[0];
    expect(selectedOption?.textContent).toContain("Gamma Labs");
    expect(selectedOption?.textContent).toContain("(other month)");

    // Save without changing slot #1 — payload should still include otherMonthId
    mockDbSelectQueue.push([{ role: "admin" }]);
    mockTxSelectQueue.push([
      { id: otherMonthId, status: "approved", isSample: false },
    ]);
    mockTxDeleteWhere.mockResolvedValue(undefined);
    mockTxInsertValues.mockResolvedValue(undefined);

    fireEvent.click(screen.getByRole("button", { name: "Save Top 10" }));

    await waitFor(() => {
      expect(
        screen.getByText(/The home page shows the previous month's Top 10/i)
      ).toBeTruthy();
    });

    expect(mockTxInsertValues).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ rank: 1, startupId: otherMonthId }),
      ])
    );
  });
});

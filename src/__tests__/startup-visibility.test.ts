import { describe, it, expect, vi, beforeEach } from "vitest";
import { db } from "@/db";
import { getStartupBySlug } from "@/server/startups";
import * as supabaseServer from "@/lib/supabase/server";
import StartupDetailPage, { generateMetadata } from "@/app/startup/[slug]/page";
import OgImage from "@/app/startup/[slug]/opengraph-image";
import { notFound } from "next/navigation";

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/og", () => ({
  ImageResponse: vi.fn((element: unknown) => ({ element })),
}));

const OWNER_ID = "owner-user-1111";
const OTHER_USER_ID = "other-user-2222";
const ADMIN_ID = "admin-user-3333";

function makeRawStartup(status: "approved" | "pending" | "rejected" | "awaiting_payment") {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    slug: "secret-startup",
    name: "Secret Startup",
    tagline: "Confidential AI tool",
    ideaTitle: "Confidential AI tool",
    description: "Private description that must not leak",
    fullStory: "",
    category: "AI",
    countryCode: "US",
    region: "",
    city: "",
    remoteFirst: false,
    stage: "MVP",
    month: "2026-11-01",
    monthLabel: "November 2026",
    websiteUrl: "https://example.com",
    logoType: "initials",
    logoColor: "#ff6600",
    thumbnail: null,
    coverImage: null,
    founderJson: {},
    problem: "",
    solution: "",
    keyFeaturesJson: [],
    techStackJson: [],
    traction: "",
    viewsCount: 10,
    reviewedBy: null,
    approvedAt: null,
    createdAt: new Date("2026-11-01"),
    updatedAt: new Date("2026-11-01"),
    ownerId: OWNER_ID,
    status,
    isSample: false,
  };
}

function mockDbForVisibleStartup(rawStartup: ReturnType<typeof makeRawStartup>, withUser: boolean) {
  const selectSpy = vi.spyOn(db, "select");

  // 1. startup query
  selectSpy.mockReturnValueOnce({
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue([rawStartup]),
      }),
    }),
  } as never);

  if (withUser) {
    // 2. user vote query
    selectSpy.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([]),
        }),
      }),
    } as never);
    // 3. user save query
    selectSpy.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([]),
        }),
      }),
    } as never);
  }

  // 4. comments query
  selectSpy.mockReturnValueOnce({
    from: vi.fn().mockReturnValue({
      leftJoin: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    }),
  } as never);

  // vote count result
  vi.spyOn(db, "execute").mockResolvedValueOnce([{ count: 5 }] as never);
}

function mockDbForHiddenStartup(rawStartup: ReturnType<typeof makeRawStartup>) {
  vi.spyOn(db, "select").mockReturnValueOnce({
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue([rawStartup]),
      }),
    }),
  } as never);
}

describe("Startup visibility for non-approved startups", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("getStartupBySlug", () => {
    it("returns approved startup for signed-out, other user, owner, and admin", async () => {
      mockDbForVisibleStartup(makeRawStartup("approved"), false);
      expect(await getStartupBySlug("secret-startup")).not.toBeNull();

      vi.restoreAllMocks();
      mockDbForVisibleStartup(makeRawStartup("approved"), true);
      expect(await getStartupBySlug("secret-startup", OTHER_USER_ID)).not.toBeNull();

      vi.restoreAllMocks();
      mockDbForVisibleStartup(makeRawStartup("approved"), true);
      expect(await getStartupBySlug("secret-startup", OWNER_ID)).not.toBeNull();

      vi.restoreAllMocks();
      mockDbForVisibleStartup(makeRawStartup("approved"), true);
      expect(
        await getStartupBySlug("secret-startup", ADMIN_ID, undefined, { isAdmin: true })
      ).not.toBeNull();
    });

    it.each(["rejected", "pending", "awaiting_payment"] as const)(
      "returns null for %s startup when viewer is signed-out or another user",
      async (status) => {
        const executeSpy = vi.spyOn(db, "execute");
        mockDbForHiddenStartup(makeRawStartup(status));
        const signedOutResult = await getStartupBySlug("secret-startup");
        expect(signedOutResult).toBeNull();
        expect(executeSpy).not.toHaveBeenCalled();

        vi.restoreAllMocks();
        const executeSpy2 = vi.spyOn(db, "execute");
        mockDbForHiddenStartup(makeRawStartup(status));
        const otherUserResult = await getStartupBySlug("secret-startup", OTHER_USER_ID);
        expect(otherUserResult).toBeNull();
        expect(executeSpy2).not.toHaveBeenCalled();
      }
    );

    it.each(["rejected", "pending", "awaiting_payment"] as const)(
      "returns %s startup to its owner and to an admin without tracking views",
      async (status) => {
        mockDbForVisibleStartup(makeRawStartup(status), true);
        const ownerResult = await getStartupBySlug("secret-startup", OWNER_ID, "hash-1");
        expect(ownerResult).not.toBeNull();
        expect(ownerResult?.startup.status).toBe(status);
        // Only the vote count query runs; no startup_views insert
        expect(db.execute).toHaveBeenCalledTimes(1);

        vi.restoreAllMocks();
        mockDbForVisibleStartup(makeRawStartup(status), true);
        const adminResult = await getStartupBySlug("secret-startup", ADMIN_ID, "hash-2", {
          isAdmin: true,
        });
        expect(adminResult).not.toBeNull();
        expect(adminResult?.startup.status).toBe(status);
        expect(db.execute).toHaveBeenCalledTimes(1);
      }
    );
  });

  describe("StartupDetailPage, generateMetadata, and opengraph-image", () => {
    it("generateMetadata returns generic not-found metadata and no startup name for hidden startup", async () => {
      vi.spyOn(supabaseServer, "getCurrentUserProfile").mockResolvedValue(null);
      mockDbForHiddenStartup(makeRawStartup("rejected"));

      const meta = await generateMetadata({
        params: Promise.resolve({ slug: "secret-startup" }),
      });

      expect(meta.title).toBe("Startup Not Found | Startup Showcase");
      expect(meta.description).toBeUndefined();
      expect(meta.robots).toEqual({ index: false, follow: false });
      expect(JSON.stringify(meta)).not.toContain("Secret Startup");
      expect(JSON.stringify(meta)).not.toContain("Private description");
    });

    it("generateMetadata returns startup title when owner views their pending startup", async () => {
      vi.spyOn(supabaseServer, "getCurrentUserProfile").mockResolvedValue({
        user: { id: OWNER_ID } as never,
        profile: { id: OWNER_ID, role: "founder", displayName: "Owner" } as never,
      });
      mockDbForVisibleStartup(makeRawStartup("pending"), true);

      const meta = await generateMetadata({
        params: Promise.resolve({ slug: "secret-startup" }),
      });

      expect(JSON.stringify(meta.title)).toContain("Secret Startup");
    });

    it("StartupDetailPage calls notFound() for signed-out or non-owner viewing a non-approved startup", async () => {
      vi.spyOn(supabaseServer, "getCurrentUserProfile").mockResolvedValue({
        user: { id: OTHER_USER_ID } as never,
        profile: { id: OTHER_USER_ID, role: "community", displayName: "Visitor" } as never,
      });
      mockDbForHiddenStartup(makeRawStartup("pending"));

      await expect(
        StartupDetailPage({ params: Promise.resolve({ slug: "secret-startup" }) })
      ).rejects.toThrow("NEXT_NOT_FOUND");
      expect(notFound).toHaveBeenCalled();
    });

    it("opengraph-image calls notFound() for a non-approved startup and leaks no startup name", async () => {
      mockDbForHiddenStartup(makeRawStartup("awaiting_payment"));

      await expect(
        OgImage({ params: Promise.resolve({ slug: "secret-startup" }) })
      ).rejects.toThrow("NEXT_NOT_FOUND");
      expect(notFound).toHaveBeenCalled();
    });
  });
});

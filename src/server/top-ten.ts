import "server-only";
import { unstable_cache } from "next/cache";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, monthlyTopStartups, profiles, startups } from "@/db/schema";
import { formatStartupRow } from "@/server/startups";

export interface TopTenItem {
  rank: number;
  slug: string;
  name: string;
  category: string;
  stage: string;
  countryCode: string;
  description: string;
  coverImage: string;
  thumbnail: string;
  logoType: string;
  logoColor: string;
}

export interface TopTenEligibleStartup {
  id: string;
  name: string;
  slug: string;
  category: string;
  countryCode: string;
  month: string;
}

export interface TopTenAdminEntry {
  rank: number;
  startupId: string;
}

export interface TopTenAdminCurrentEntry extends TopTenAdminEntry {
  name: string;
  countryCode: string;
}

export interface TopTenAdminData {
  eligible: TopTenEligibleStartup[];
  current: TopTenAdminCurrentEntry[];
  publishedMonths: string[];
}

/**
 * Fetch published Top 10 startups for a single month (ordered by rank).
 * Never includes sort_priority or admin fields, and silently omits any startup
 * that is no longer approved or is marked as a sample.
 */
async function getTopTenForMonthUncached(month: string): Promise<TopTenItem[]> {
  const rows = await db
    .select({
      topMonth: monthlyTopStartups.month,
      rank: monthlyTopStartups.rank,
      startup: {
        id: startups.id,
        slug: startups.slug,
        ownerId: startups.ownerId,
        status: startups.status,
        isSample: startups.isSample,
        name: startups.name,
        ideaTitle: startups.ideaTitle,
        tagline: startups.tagline,
        description: startups.description,
        fullStory: startups.fullStory,
        category: startups.category,
        countryCode: startups.countryCode,
        region: startups.region,
        city: startups.city,
        remoteFirst: startups.remoteFirst,
        location: startups.location,
        stage: startups.stage,
        month: startups.month,
        monthLabel: startups.monthLabel,
        websiteUrl: startups.websiteUrl,
        logoType: startups.logoType,
        logoColor: startups.logoColor,
        thumbnail: startups.thumbnail,
        coverImage: startups.coverImage,
        founderJson: startups.founderJson,
        problem: startups.problem,
        solution: startups.solution,
        keyFeaturesJson: startups.keyFeaturesJson,
        techStackJson: startups.techStackJson,
        traction: startups.traction,
        viewsCount: startups.viewsCount,
        reviewedBy: startups.reviewedBy,
        approvedAt: startups.approvedAt,
        createdAt: startups.createdAt,
        updatedAt: startups.updatedAt,
      },
    })
    .from(monthlyTopStartups)
    .innerJoin(startups, eq(monthlyTopStartups.startupId, startups.id))
    .where(
      and(
        eq(monthlyTopStartups.month, month),
        eq(startups.status, "approved"),
        eq(startups.isSample, false)
      )
    )
    .orderBy(asc(monthlyTopStartups.rank));

  const items: TopTenItem[] = [];

  for (const row of rows) {
    if (String(row.topMonth) !== month) continue;

    const formatted = formatStartupRow(
      row.startup as unknown as Record<string, unknown>
    );
    if (formatted.status !== "approved" || formatted.isSample) continue;
    if (items.length >= 10) break;

    items.push({
      rank: Number(row.rank),
      slug: formatted.slug,
      name: formatted.ideaTitle || formatted.name,
      category: formatted.category,
      stage: formatted.stage,
      countryCode: formatted.countryCode,
      description: formatted.description || formatted.tagline,
      coverImage: formatted.coverImage,
      thumbnail: formatted.thumbnail,
      logoType: formatted.logoType,
      logoColor: formatted.logoColor,
    });
  }

  return items.sort((a, b) => a.rank - b.rank);
}

export async function getTopTenForMonth(month: string): Promise<TopTenItem[]> {
  return unstable_cache(
    () => getTopTenForMonthUncached(month),
    ["public-home-top-ten", month],
    { revalidate: 60, tags: ["public-home"] }
  )();
}

/**
 * Returns true only when `month` ("YYYY-MM-01") has a complete set of 10 valid,
 * distinct, approved, non-sample startups in monthly_top_startups (ranks 1..10).
 */
export async function isMonthTopTenComplete(month: string): Promise<boolean> {
  const rows = await db
    .select({
      rank: monthlyTopStartups.rank,
      startupId: monthlyTopStartups.startupId,
    })
    .from(monthlyTopStartups)
    .innerJoin(startups, eq(monthlyTopStartups.startupId, startups.id))
    .where(
      and(
        eq(monthlyTopStartups.month, month),
        eq(startups.status, "approved"),
        eq(startups.isSample, false)
      )
    );

  const validRanks = new Set<number>();
  const validStartupIds = new Set<string>();

  for (const row of rows) {
    const rank = Number(row.rank);
    if (
      !Number.isInteger(rank) ||
      rank < 1 ||
      rank > 10 ||
      !row.startupId ||
      validRanks.has(rank) ||
      validStartupIds.has(row.startupId)
    ) {
      continue;
    }
    validRanks.add(rank);
    validStartupIds.add(row.startupId);
  }

  return validRanks.size === 10 && validStartupIds.size === 10;
}

/**
 * Admin read helper: fetch eligible approved non-sample startups and current Top 10 entries for a month.
 */
export async function getTopTenAdminData(
  month: string,
  includeAllMonths: boolean
): Promise<TopTenAdminData> {
  const eligibleConditions = includeAllMonths
    ? and(eq(startups.status, "approved"), eq(startups.isSample, false))
    : and(
        eq(startups.status, "approved"),
        eq(startups.isSample, false),
        eq(startups.month, month)
      );

  const [eligibleRows, currentRows, publishedMonthRows] = await Promise.all([
    db
      .select({
        id: startups.id,
        name: startups.name,
        ideaTitle: startups.ideaTitle,
        slug: startups.slug,
        category: startups.category,
        countryCode: startups.countryCode,
        month: startups.month,
      })
      .from(startups)
      .where(eligibleConditions)
      .orderBy(asc(startups.name)),
    db
      .select({
        rank: monthlyTopStartups.rank,
        startupId: monthlyTopStartups.startupId,
        name: startups.name,
        ideaTitle: startups.ideaTitle,
        countryCode: startups.countryCode,
      })
      .from(monthlyTopStartups)
      .innerJoin(startups, eq(monthlyTopStartups.startupId, startups.id))
      .where(eq(monthlyTopStartups.month, month))
      .orderBy(asc(monthlyTopStartups.rank)),
    db
      .selectDistinct({ month: monthlyTopStartups.month })
      .from(monthlyTopStartups)
      .orderBy(desc(monthlyTopStartups.month)),
  ]);

  return {
    eligible: eligibleRows.map((row) => ({
      id: row.id,
      name: row.ideaTitle || row.name,
      slug: row.slug,
      category: row.category,
      countryCode: row.countryCode.toUpperCase(),
      month: String(row.month),
    })),
    current: currentRows.map((row) => ({
      rank: Number(row.rank),
      startupId: row.startupId,
      name: row.ideaTitle || row.name || "",
      countryCode: (row.countryCode || "US").toUpperCase(),
    })),
    publishedMonths: publishedMonthRows.map((row) => String(row.month)),
  };
}

/**
 * Admin write helper: atomically replace a month's Top 10 entries and write an audit_log entry.
 */
export async function setMonthlyTopStartups(
  month: string,
  entries: TopTenAdminEntry[],
  adminUserId: string
): Promise<void> {
  const adminProfile = await db
    .select({ role: profiles.role })
    .from(profiles)
    .where(eq(profiles.id, adminUserId))
    .limit(1);

  if (!adminProfile[0] || adminProfile[0].role !== "admin") {
    throw new Error("Forbidden: Admin privileges required.");
  }

  await db.transaction(async (tx) => {
    if (entries.length > 0) {
      const startupIds = entries.map((e) => e.startupId);
      const validStartups = await tx
        .select({
          id: startups.id,
          status: startups.status,
          isSample: startups.isSample,
        })
        .from(startups)
        .where(inArray(startups.id, startupIds));

      const validMap = new Map(validStartups.map((s) => [s.id, s]));
      for (const entry of entries) {
        const found = validMap.get(entry.startupId);
        if (!found) {
          throw new Error("Startup not found or not approved.");
        }
        if (found.status !== "approved" || found.isSample) {
          throw new Error(
            "Startup not found or not approved (only non-sample approved startups can be placed in the Top 10)."
          );
        }
      }
    }

    await tx
      .delete(monthlyTopStartups)
      .where(eq(monthlyTopStartups.month, month));

    if (entries.length > 0) {
      await tx.insert(monthlyTopStartups).values(
        entries.map((entry) => ({
          month,
          rank: entry.rank,
          startupId: entry.startupId,
          chosenBy: adminUserId,
        }))
      );
    }

    await tx.insert(auditLog).values({
      actorId: adminUserId,
      action: "top10.set",
      targetType: "monthly_top_startups",
      targetId: month,
      metadata: {
        month,
        count: entries.length,
        entries: entries.map((e) => ({ rank: e.rank, startup_id: e.startupId })),
      },
    });
  });
}

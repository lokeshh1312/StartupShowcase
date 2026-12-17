import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import {
  getLeaderboard,
  listMonths,
  listCategories,
} from "@/server/startups";
import { getCurrentUserProfile } from "@/lib/supabase/server";
import { MonthSelector } from "@/components/discovery/month-selector";
import { TopTenLeaderboard } from "@/components/discovery/top-ten-leaderboard";
import { EvaluationProcess } from "@/components/discovery/evaluation-process";
import { TopTenSubmissionPopup } from "@/components/discovery/top-ten-submission-popup";
import { LeaderboardTable } from "@/components/startup/leaderboard-table";
import { getTopTenForMonth, isMonthTopTenComplete } from "@/server/top-ten";
import { getEasternMonthStartString } from "@/lib/dates";
import { captureException } from "@/lib/error-tracking";
import {
  createMetadata,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  buildItemListJsonLd,
  DEFAULT_SITE_TITLE,
  DEFAULT_SITE_DESCRIPTION,
} from "@/lib/seo";
import { JsonLd } from "@/components/common/json-ld";
import { HomeCounterBadge } from "@/components/common/home-counter-badge";
// TEMPORARY: remove after the 10 Jan 2027 results announcement
import { DeadlineStrip } from "@/components/common/deadline-strip";
import type { Metadata } from "next";

export const HOME_LIST_LIMIT = 500;

interface HomePageProps {
  searchParams?: Promise<{
    month?: string;
    page?: string;
  }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return createMetadata({
    title: DEFAULT_SITE_TITLE,
    description: DEFAULT_SITE_DESCRIPTION,
    path: "/",
    robots: {
      index: true,
      follow: true,
    },
  });
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = searchParams ? await searchParams : {};

  // Canonical rule: ?page=1 redirects to clean URL
  if (resolvedParams.page === "1") {
    redirect(resolvedParams.month ? `/?month=${resolvedParams.month}` : "/");
  }

  const requestedMonth = resolvedParams.month;
  const currentEasternMonth = getEasternMonthStartString();

  // Parallelize independent lookups (and when ?month= is provided, Top 10 for that month too)
  const authPromise = getCurrentUserProfile();
  const monthsPromise = listMonths();
  const categoriesPromise = listCategories();
  const topTenPromise = requestedMonth
    ? getTopTenForMonth(requestedMonth).catch((err: unknown) => {
        captureException(err, {
          componentName: "HomePage",
          actionName: "getTopTenForMonth",
        });
        return [];
      })
    : null;
  const isCompletePromise = isMonthTopTenComplete(currentEasternMonth).catch(
    (err: unknown) => {
      captureException(err, {
        componentName: "HomePage",
        actionName: "isMonthTopTenComplete",
      });
      // Fail closed: do not show the popup if Top 10 data cannot be read
      return true;
    }
  );

  // When ?month= is known, only await auth (already cached from RootLayout) before starting leaderboard
  const authData = await authPromise;
  const user = authData?.user;
  const isAdmin = authData?.profile?.role === "admin";
  const months = requestedMonth ? null : await monthsPromise;
  const activeMonth = requestedMonth || months?.[0]?.id || "2026-10-01";

  const [
    resolvedMonths,
    leaderboardData,
    categories,
    topTenItems,
    isCurrentMonthTopTenComplete,
  ] = await Promise.all([
    months ? Promise.resolve(months) : monthsPromise,
    isAdmin
      ? getLeaderboard(activeMonth, 1, HOME_LIST_LIMIT, user?.id, {
          includePinned: true,
        })
      : user?.id
        ? getLeaderboard(activeMonth, 1, HOME_LIST_LIMIT, user.id)
        : getLeaderboard(activeMonth, 1, HOME_LIST_LIMIT),
    categoriesPromise,
    topTenPromise ??
      getTopTenForMonth(activeMonth).catch((err: unknown) => {
        captureException(err, {
          componentName: "HomePage",
          actionName: "getTopTenForMonth",
        });
        return [];
      }),
    isCompletePromise,
  ]);
  const topTenPopupEligible = !isCurrentMonthTopTenComplete;
  const topCategories = categories
    .filter((c) => c.count > 0)
    .slice(0, 8);

  // JSON-LD Structured Data
  const orgJsonLd = buildOrganizationJsonLd();
  const siteJsonLd = buildWebSiteJsonLd();
  const leaderboardJsonLd = buildItemListJsonLd(
    leaderboardData.items.slice(0, 10),
    `${leaderboardData.monthLabel} Leaderboard`,
    `/?month=${activeMonth}`
  );

  return (
    <div className="relative isolate min-h-screen">
      {/* TEMPORARY: remove after the 10 Jan 2027 results announcement */}
      <DeadlineStrip />

      {/* Structured Data */}
      <JsonLd data={orgJsonLd} />
      <JsonLd data={siteJsonLd} />
      <JsonLd data={leaderboardJsonLd} />

      {/* Top Header Flow: Heading -> Month Tabs -> Top 10 -> Category Chips */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-[30px]">
        {/* Section Header */}
        <section aria-label="Page introduction" className="text-center">
          <h1
            id="main-heading"
            className="text-[30px] sm:text-[36px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.15] text-center font-calibri min-w-0"
            style={{ fontFamily: "Calibri, var(--font-carlito), Arial, sans-serif" }}
          >
            Showcase Your Idea/Startup to the World
          </h1>
        </section>

        {/* Month Selector Carousel / Tabs */}
        <section aria-label="Month selection" className="mt-[14px]">
          <MonthSelector months={resolvedMonths} activeMonth={activeMonth} />
        </section>

        {/* Top 10 Leaderboard for selected month */}
        <TopTenLeaderboard items={topTenItems} month={activeMonth} />

        {/* 4-Step Startup Evaluation Process */}
        <EvaluationProcess />

        {/* Startup List Heading */}
        <h2 className="mt-10 sm:mt-12 mb-6 text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white text-center">
          Explore this month&apos;s startups
        </h2>

        {/* Category Chips Section */}
        <section
          id="startup-list"
          aria-label="Categories"
          className="space-y-1.5 sm:space-y-0 scroll-mt-24"
        >
          {/* View all categories link on mobile (< 640px) */}
          <div className="sm:hidden">
            <Link
              href="/categories"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 hover:underline inline-flex items-center gap-1"
            >
              <span>View all categories</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Category Chips Row */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            <Link
              href="/categories"
              className="bg-brand-500 hover:bg-brand-600 dark:bg-brand-600 dark:hover:bg-brand-700 text-white dark:text-[#0e0d0d] rounded-full px-4 py-2 text-xs font-semibold shadow-xs whitespace-nowrap shrink-0 transition-colors"
            >
              All
            </Link>
            {topCategories.map((cat) => {
              const slug = encodeURIComponent(
                cat.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
              );
              return (
                <Link
                  key={cat.id}
                  href={`/categories/${slug}`}
                  className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-brand-500/50 hover:bg-slate-50 dark:hover:bg-white/10 rounded-full px-4 py-2 text-xs font-medium transition-all shadow-2xs dark:shadow-none whitespace-nowrap shrink-0"
                >
                  {cat.name}
                </Link>
              );
            })}
            {/* View all categories link on sm and wider at the right end */}
            <Link
              href="/categories"
              className="hidden sm:inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 hover:underline whitespace-nowrap shrink-0 ml-auto pl-2"
            >
              <span>View all categories</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </div>

      {/* Ranked Leaderboard List - Full Width Edge to Edge */}
      <section aria-label="Monthly ranked startups" className="w-full mt-3 pb-16 sm:pb-20">
        <LeaderboardTable
          startups={leaderboardData.items}
          emptyMessage={`No approved startups found for ${leaderboardData.monthLabel}.`}
        />
      </section>

      {/* Floating live counter badge */}
      <HomeCounterBadge />

      {/* Current-month Top 10 submission popup */}
      <TopTenSubmissionPopup
        eligible={topTenPopupEligible}
        month={currentEasternMonth}
      />
    </div>
  );
}

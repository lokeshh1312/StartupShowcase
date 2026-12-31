"use client";

import React from "react";
import Link from "next/link";
import { Image as ImageIcon, Trophy } from "lucide-react";
import { FittedImage } from "@/components/common/fitted-image";
import { StartupLogo } from "@/components/common/startup-logo";
import { CountryFlag } from "@/components/common/country-flag";
import { getCountryName, getShortCountryName } from "@/lib/validation";
import { isAllowedImageUrl } from "@/lib/images";
import type { TopTenItem } from "@/server/top-ten";

interface TopTenLeaderboardProps {
  items: TopTenItem[];
  month?: string;
  showBeFirstMessage?: boolean;
}

const fallbackGradients = [
  "from-brand-400 to-brand-500",
  "from-slate-700 to-slate-800",
  "from-rose-500 to-pink-600",
  "from-brand-500 to-brand-600",
  "from-amber-500 to-orange-600",
];

// 10 distinct gradient themes in exact order:
// yellow, teal, dark red, purple, green, pink, blue, green, blue, orange
const PLACEHOLDER_THEMES = [
  {
    cover:
      "from-amber-200 via-yellow-300 to-amber-400 dark:from-amber-900/80 dark:via-yellow-800/80 dark:to-amber-950/90",
    logoBg: "bg-amber-100 dark:bg-amber-950/60",
    logoText: "text-amber-700 dark:text-amber-300",
  },
  {
    cover:
      "from-teal-200 via-teal-300 to-cyan-400 dark:from-teal-900/80 dark:via-teal-800/80 dark:to-cyan-950/90",
    logoBg: "bg-teal-100 dark:bg-teal-950/60",
    logoText: "text-teal-700 dark:text-teal-300",
  },
  {
    cover:
      "from-rose-400 via-red-600 to-red-800 dark:from-rose-950/90 dark:via-red-900/90 dark:to-red-950",
    logoBg: "bg-red-100 dark:bg-red-950/60",
    logoText: "text-red-800 dark:text-red-300",
  },
  {
    cover:
      "from-purple-200 via-violet-300 to-purple-400 dark:from-purple-900/80 dark:via-violet-800/80 dark:to-purple-950/90",
    logoBg: "bg-purple-100 dark:bg-purple-950/60",
    logoText: "text-purple-700 dark:text-purple-300",
  },
  {
    cover:
      "from-emerald-200 via-green-300 to-emerald-400 dark:from-emerald-900/80 dark:via-green-800/80 dark:to-emerald-950/90",
    logoBg: "bg-emerald-100 dark:bg-emerald-950/60",
    logoText: "text-emerald-700 dark:text-emerald-300",
  },
  {
    cover:
      "from-pink-200 via-rose-300 to-pink-400 dark:from-pink-900/80 dark:via-rose-800/80 dark:to-pink-950/90",
    logoBg: "bg-pink-100 dark:bg-pink-950/60",
    logoText: "text-pink-700 dark:text-pink-300",
  },
  {
    cover:
      "from-sky-200 via-blue-300 to-indigo-400 dark:from-sky-900/80 dark:via-blue-800/80 dark:to-indigo-950/90",
    logoBg: "bg-blue-100 dark:bg-blue-950/60",
    logoText: "text-blue-700 dark:text-blue-300",
  },
  {
    cover:
      "from-lime-200 via-emerald-300 to-teal-400 dark:from-lime-900/80 dark:via-emerald-800/80 dark:to-teal-950/90",
    logoBg: "bg-green-100 dark:bg-green-950/60",
    logoText: "text-green-700 dark:text-green-300",
  },
  {
    cover:
      "from-blue-200 via-sky-300 to-cyan-400 dark:from-blue-900/80 dark:via-sky-800/80 dark:to-cyan-950/90",
    logoBg: "bg-sky-100 dark:bg-sky-950/60",
    logoText: "text-sky-700 dark:text-sky-300",
  },
  {
    cover:
      "from-orange-200 via-amber-300 to-orange-400 dark:from-orange-900/80 dark:via-amber-800/80 dark:to-orange-950/90",
    logoBg: "bg-orange-100 dark:bg-orange-950/60",
    logoText: "text-orange-700 dark:text-orange-300",
  },
] as const;

export function TopTenLeaderboard({
  items,
  month = "",
  showBeFirstMessage = false,
}: TopTenLeaderboardProps) {
  const slots = Array.from({ length: 10 }, (_, idx) => {
    const rank = idx + 1;
    const item = items.find((i) => i.rank === rank) ?? null;
    return { rank, item };
  });
  const showBeFirstBanner =
    showBeFirstMessage && !slots.some((slot) => slot.item !== null);

  return (
    <section aria-label="Top 10 startups" className="w-full mt-5">
      {showBeFirstBanner && (
        <div
          data-testid="top-ten-be-first"
          className="mx-auto mb-5 sm:mb-6 max-w-2xl rounded-2xl border border-slate-200 dark:border-[#2a2a2a] bg-white dark:bg-[#161616] px-4 py-4 sm:px-6 sm:py-5 text-center shadow-2xs"
        >
          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-orange-50 dark:bg-orange-950/60 text-[#ff6600]">
            <Trophy className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Be the first featured
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            No startup has been featured in this month&apos;s Top 10 yet. List your startup now for a chance to take a spot.
          </p>
          <div className="mt-3.5 flex justify-center">
            <Link
              href="/submit"
              className="inline-flex w-full max-w-xs sm:w-auto items-center justify-center rounded-full bg-[#ff6600] hover:bg-[#e65c00] px-5 py-2 text-sm font-bold text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6600] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#161616]"
            >
              List your startup
            </Link>
          </div>
        </div>
      )}

      {/* Cards Row (phone horizontal carousel) / Grid (tablet) / Flex Wrap (desktop) */}
      <div className="flex flex-row overflow-x-auto snap-x snap-mandatory gap-3 overscroll-x-contain no-scrollbar -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 sm:grid sm:grid-cols-1 sm:gap-2 sm:overflow-visible sm:snap-none sm:overscroll-x-auto lg:flex lg:flex-wrap lg:justify-center lg:[--top10-gap:20px] xl:[--top10-gap:28px] 2xl:[--top10-gap:36px] lg:gap-x-[var(--top10-gap)] lg:gap-y-10 xl:gap-y-12 2xl:gap-y-14 xl:w-[min(calc(100vw-3rem),1680px)] xl:relative xl:left-1/2 xl:-translate-x-1/2">
        {slots.map(({ rank, item }, index) => {
          if (!item) {
            const theme = PLACEHOLDER_THEMES[(rank - 1) % PLACEHOLDER_THEMES.length];

            return (
              <div
                key={`${month}-placeholder-${rank}`}
                role="group"
                aria-label={`Top 10 spot ${rank}: not announced yet`}
                className="shrink-0 w-[82vw] max-w-[340px] snap-start rounded-none bg-transparent border-0 p-0 min-w-0 sm:shrink sm:w-auto sm:max-w-none sm:rounded-3xl sm:bg-white sm:dark:bg-[#161616] sm:border sm:border-white sm:dark:border-[#161616] sm:p-4 lg:w-[calc((100%-4*var(--top10-gap))/5)] lg:bg-transparent lg:dark:bg-transparent lg:border-0 lg:dark:border-0 lg:p-0 lg:rounded-none"
              >
                <div aria-hidden="true">
                  {/* Phone Placeholder (< 640px): big thumbnail on top, logo + skeleton lines below */}
                  <div className="sm:hidden min-w-0">
                    <div
                      className={`relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-[#2a2a2a] bg-gradient-to-br ${theme.cover} flex items-center justify-center shadow-2xs`}
                    >
                      <span className="pointer-events-none absolute -top-6 -left-6 w-24 h-24 rounded-full bg-white/25 dark:bg-white/10" />
                      <span className="pointer-events-none absolute -bottom-8 -right-4 w-28 h-28 rounded-full bg-white/20 dark:bg-white/10" />
                      <span className="relative text-white text-4xl font-bold select-none">
                        ?
                      </span>
                    </div>

                    <div className="flex items-start gap-2.5 mt-3 min-w-0">
                      <span
                        aria-hidden="true"
                        data-rank-badge="true"
                        className="w-7 h-7 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums"
                      >
                        {rank}
                      </span>
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-base shrink-0 ${theme.logoBg} ${theme.logoText}`}
                      >
                        ?
                      </div>
                      <div className="min-w-0 flex-1 space-y-2 pt-1 min-h-[3.75rem]">
                        <div className="h-4 w-3/4 rounded-full bg-slate-200 dark:bg-white/15" />
                        <div className="h-3.5 w-1/2 rounded-full bg-slate-200 dark:bg-white/15" />
                      </div>
                    </div>
                  </div>

                  {/* Tablet Placeholder (640px - 1023px): single row */}
                  <div className="hidden sm:flex lg:hidden items-center gap-3.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0 w-6"
                    >
                      {rank}
                    </span>
                    <div
                      className={`relative w-24 h-16 rounded-lg overflow-hidden bg-gradient-to-br ${theme.cover} flex items-center justify-center shrink-0`}
                    >
                      <span className="pointer-events-none absolute -top-4 -left-4 w-12 h-12 rounded-full bg-white/25 dark:bg-white/10" />
                      <span className="pointer-events-none absolute -bottom-5 -right-3 w-14 h-14 rounded-full bg-white/20 dark:bg-white/10" />
                      <span className="relative text-white text-2xl font-bold select-none">
                        ?
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-4 w-3/5 rounded-full bg-slate-200 dark:bg-white/15" />
                      <div className="h-3 w-2/5 rounded-full bg-slate-200 dark:bg-white/15" />
                    </div>
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-base shrink-0 ${theme.logoBg} ${theme.logoText}`}
                    >
                      ?
                    </div>
                  </div>

                  {/* Desktop Placeholder (>= 1024px): big thumbnail on top, logo + skeleton lines below */}
                  <div className="hidden lg:block min-w-0">
                    <div
                      className={`relative w-full aspect-video rounded-2xl overflow-hidden bg-gradient-to-br ${theme.cover} flex items-center justify-center shadow-2xs`}
                    >
                      <span className="pointer-events-none absolute -top-6 -left-6 w-24 h-24 rounded-full bg-white/25 dark:bg-white/10" />
                      <span className="pointer-events-none absolute -bottom-8 -right-4 w-28 h-28 rounded-full bg-white/20 dark:bg-white/10" />
                      <span className="relative text-white text-4xl font-bold select-none">
                        ?
                      </span>
                    </div>

                    <div className="flex items-start gap-2 xl:gap-2.5 2xl:gap-3 mt-3 min-w-0">
                      <span
                        aria-hidden="true"
                        data-rank-badge="true"
                        className="w-6 h-6 xl:w-7 xl:h-7 2xl:w-8 2xl:h-8 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[11px] xl:text-xs 2xl:text-sm font-bold flex items-center justify-center shrink-0 tabular-nums"
                      >
                        {rank}
                      </span>
                      <div
                        className={`w-8 h-8 xl:w-10 xl:h-10 2xl:w-11 2xl:h-11 rounded-lg xl:rounded-xl flex items-center justify-center font-bold text-sm xl:text-base shrink-0 ${theme.logoBg} ${theme.logoText}`}
                      >
                        ?
                      </div>
                      <div className="min-w-0 flex-1 space-y-2 pt-1 min-h-[3.75rem]">
                        <div className="h-3.5 xl:h-4 2xl:h-[18px] w-3/4 xl:w-4/5 rounded-full bg-slate-200 dark:bg-white/15" />
                        <div className="h-3 xl:h-3.5 2xl:h-4 w-1/2 xl:w-3/5 rounded-full bg-slate-200 dark:bg-white/15" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          const rawImage = item.coverImage || item.thumbnail;
          const hasImage = Boolean(rawImage && isAllowedImageUrl(rawImage));
          const gradientClass =
            fallbackGradients[index % fallbackGradients.length];
          const shortCountry = getShortCountryName(item.countryCode);
          const fullCountry = getCountryName(item.countryCode);

          return (
            <Link
              key={`${month}-${item.slug}-${item.rank}`}
              href={`/startup/${item.slug}`}
              aria-label={`Rank ${item.rank}: ${item.name}`}
              className="group block shrink-0 w-[82vw] max-w-[340px] snap-start rounded-none bg-transparent border-0 p-0 min-w-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:rounded-2xl focus-visible:ring-offset-2 sm:shrink sm:w-auto sm:max-w-none sm:rounded-3xl sm:bg-white sm:dark:bg-[#161616] sm:border sm:border-white sm:dark:border-[#161616] sm:hover:bg-slate-50 sm:dark:hover:bg-[#1c1c1c] sm:hover:border-slate-50 sm:dark:hover:border-[#1c1c1c] sm:p-4 sm:focus-visible:rounded-3xl sm:focus-visible:ring-offset-0 lg:w-[calc((100%-4*var(--top10-gap))/5)] lg:bg-transparent lg:dark:bg-transparent lg:border-0 lg:dark:border-0 lg:hover:bg-transparent lg:dark:hover:bg-transparent lg:hover:border-0 lg:dark:hover:border-0 lg:p-0 lg:rounded-none lg:focus-visible:rounded-2xl lg:focus-visible:ring-offset-2"
            >
              {/* Phone Layout (< 640px): swipeable card with big image on top, rank + logo + text below */}
              <div className="sm:hidden min-w-0">
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-[#2a2a2a] shadow-2xs">
                  {hasImage ? (
                    <FittedImage
                      src={rawImage!}
                      alt={item.name}
                      sizes="82vw"
                    />
                  ) : (
                    <div
                      className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${gradientClass} text-white`}
                    >
                      <ImageIcon className="w-6 h-6 opacity-90" />
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-2.5 mt-3 min-w-0">
                  <span
                    aria-hidden="true"
                    data-rank-badge="true"
                    className="w-7 h-7 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums"
                  >
                    {item.rank}
                  </span>
                  <StartupLogo
                    name={item.name}
                    category={item.category}
                    logoType={item.logoType}
                    logoColor={item.logoColor}
                    logoUrl={item.thumbnail || undefined}
                    className="!w-10 !h-10 !rounded-lg !p-2 text-sm shrink-0"
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-base text-slate-900 dark:text-white line-clamp-1 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                      {item.name}
                    </h3>
                    <p className="text-sm leading-snug text-slate-600 dark:text-slate-400 line-clamp-2 break-words [overflow-wrap:anywhere] min-h-[2.5rem] mt-0.5">
                      {item.description}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1.5 min-w-0">
                      <span className="truncate">{item.category}</span>
                      <span aria-hidden="true" className="shrink-0">
                        ·
                      </span>
                      <span className="shrink-0">{item.stage}</span>
                      <span aria-hidden="true" className="shrink-0">
                        ·
                      </span>
                      <span
                        className="inline-flex items-center gap-1 shrink-0"
                        title={fullCountry}
                        aria-label={fullCountry}
                      >
                        <CountryFlag
                          code={item.countryCode}
                          className="text-sm"
                        />
                        <span>{shortCountry}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tablet Layout (640px - 1023px): single row */}
              <div className="hidden sm:flex lg:hidden items-center gap-3.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0 w-6"
                >
                  {item.rank}
                </span>

                <div
                  className="relative w-24 h-16 rounded-lg overflow-hidden border border-slate-200/80 dark:border-white/10 shrink-0 shadow-2xs"
                  aria-hidden="true"
                >
                  {hasImage ? (
                    <FittedImage
                      src={rawImage!}
                      alt={item.name}
                      sizes="96px"
                    />
                  ) : (
                    <div
                      className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${gradientClass} text-white`}
                    >
                      <ImageIcon className="w-4 h-4 opacity-90" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-sm xl:text-base text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors line-clamp-1">
                    {item.name}
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0 mt-0.5">
                    <span className="truncate">{item.category}</span>
                    <span aria-hidden="true" className="shrink-0">
                      ·
                    </span>
                    <span className="shrink-0">{item.stage}</span>
                    <span aria-hidden="true" className="shrink-0">
                      ·
                    </span>
                    <span
                      className="inline-flex items-center gap-1 shrink-0"
                      title={fullCountry}
                      aria-label={fullCountry}
                    >
                      <CountryFlag
                        code={item.countryCode}
                        className="text-sm"
                      />
                      <span>{shortCountry}</span>
                    </span>
                  </div>
                  <p className="text-xs leading-snug text-slate-600 dark:text-slate-400 break-words [overflow-wrap:anywhere] mt-1 line-clamp-1">
                    {item.description}
                  </p>
                </div>

                <StartupLogo
                  name={item.name}
                  category={item.category}
                  logoType={item.logoType}
                  logoColor={item.logoColor}
                  logoUrl={item.thumbnail || undefined}
                  size="md"
                  className="shrink-0"
                />
              </div>

              {/* Desktop Layout (>= 1024px): big thumbnail on top, logo + text below */}
              <div className="hidden lg:block min-w-0">
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/10 shadow-2xs">
                  {hasImage ? (
                    <FittedImage
                      src={rawImage!}
                      alt={item.name}
                      sizes="(min-width: 1536px) 307px, (min-width: 1280px) 275px, 180px"
                      className="transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                    />
                  ) : (
                    <div
                      className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${gradientClass} text-white transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none`}
                    >
                      <ImageIcon className="w-6 h-6 opacity-90" />
                    </div>
                  )}

                </div>

                <div className="flex items-start gap-2 xl:gap-2.5 2xl:gap-3 mt-3 min-w-0">
                  <span
                    aria-hidden="true"
                    data-rank-badge="true"
                    className="w-6 h-6 xl:w-7 xl:h-7 2xl:w-8 2xl:h-8 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[11px] xl:text-xs 2xl:text-sm font-bold flex items-center justify-center shrink-0 tabular-nums"
                  >
                    {item.rank}
                  </span>
                  <StartupLogo
                    name={item.name}
                    category={item.category}
                    logoType={item.logoType}
                    logoColor={item.logoColor}
                    logoUrl={item.thumbnail || undefined}
                    className="!w-8 !h-8 xl:!w-10 xl:!h-10 2xl:!w-11 2xl:!h-11 !rounded-lg xl:!rounded-xl !p-1.5 xl:!p-2 text-xs xl:text-sm 2xl:text-base shrink-0"
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-sm xl:text-base 2xl:text-lg text-slate-900 dark:text-white line-clamp-1 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                      {item.name}
                    </h3>
                    <p className="text-xs xl:text-sm leading-snug text-slate-600 dark:text-slate-400 line-clamp-2 break-words [overflow-wrap:anywhere] min-h-[2.25rem] xl:min-h-[2.5rem] mt-0.5">
                      {item.description}
                    </p>
                    <div className="flex items-center gap-1 xl:gap-1.5 text-[11px] xl:text-xs text-slate-500 dark:text-slate-400 mt-1.5 min-w-0">
                      <span className="truncate">{item.category}</span>
                      <span aria-hidden="true" className="shrink-0">
                        ·
                      </span>
                      <span className="shrink-0">{item.stage}</span>
                      <span aria-hidden="true" className="shrink-0">
                        ·
                      </span>
                      <span
                        role="img"
                        aria-label={fullCountry}
                        title={fullCountry}
                        className="inline-flex items-center shrink-0"
                      >
                        <CountryFlag
                          code={item.countryCode}
                          className="text-sm"
                        />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

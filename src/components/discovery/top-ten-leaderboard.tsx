"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Image as ImageIcon,
} from "lucide-react";
import { FittedImage } from "@/components/common/fitted-image";
import { StartupLogo } from "@/components/common/startup-logo";
import { CountryFlag } from "@/components/common/country-flag";
import { getCountryName, getShortCountryName, formatMonthLabel } from "@/lib/validation";
import { getPreviousMonthStartString } from "@/lib/dates";
import { isAllowedImageUrl } from "@/lib/images";
import type { TopTenMonth } from "@/server/top-ten";

interface TopTenLeaderboardProps {
  months: TopTenMonth[];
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

export function TopTenLeaderboard({ months }: TopTenLeaderboardProps) {
  const effectiveMonths: TopTenMonth[] =
    months.length > 0
      ? months
      : (() => {
          const prevId = getPreviousMonthStartString();
          return [{ id: prevId, label: formatMonthLabel(prevId), items: [] }];
        })();

  const [selectedMonthId, setSelectedMonthId] = useState<string>(
    effectiveMonths[0].id
  );
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!dropdownOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dropdownOpen]);

  const activeMonth =
    effectiveMonths.find((m) => m.id === selectedMonthId) ?? effectiveMonths[0];
  const hasMultipleMonths = effectiveMonths.length > 1;
  const slots = Array.from({ length: 10 }, (_, idx) => {
    const rank = idx + 1;
    const item = activeMonth.items.find((i) => i.rank === rank) ?? null;
    return { rank, item };
  });

  const handleExploreClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById("startup-list");
    if (!target) return;
    e.preventDefault();
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" });
  };

  return (
    <section aria-labelledby="top-ten-heading" className="w-full">
      {/* Header Row */}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2
          id="top-ten-heading"
          className="text-[24px] sm:text-[30px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.15] font-calibri min-w-0"
          style={{
            fontFamily: "Calibri, var(--font-carlito), Arial, sans-serif",
          }}
        >
          Know your place in the{" "}
          <span className="text-brand-600 dark:text-brand-400">Top 10</span>
        </h2>

        {/* Month Pill (Static when 1 month, Dropdown when >1 months) */}
        <div className="relative shrink-0" ref={dropdownRef}>
          {hasMultipleMonths ? (
            <>
              <button
                ref={triggerRef}
                type="button"
                aria-expanded={dropdownOpen}
                aria-haspopup="listbox"
                aria-label={`Selected Top 10 month: ${activeMonth.label}`}
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-brand-500/50 hover:bg-slate-50 dark:hover:bg-white/10 rounded-full px-4 py-2 text-xs font-medium transition-all shadow-2xs dark:shadow-none whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <Calendar
                  className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0"
                  aria-hidden="true"
                />
                <span>{activeMonth.label}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${dropdownOpen ? "rotate-180" : ""
                    }`}
                  aria-hidden="true"
                />
              </button>

              {dropdownOpen && (
                <ul
                  role="listbox"
                  aria-label="Published Top 10 months"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-48 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] shadow-lg dark:shadow-none py-1.5 z-30"
                >
                  {effectiveMonths.map((m) => {
                    const isSelected = m.id === activeMonth.id;
                    return (
                      <li key={m.id} role="presentation">
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setSelectedMonthId(m.id);
                            setDropdownOpen(false);
                            triggerRef.current?.focus();
                          }}
                          className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:bg-slate-100 dark:focus-visible:bg-white/10 ${isSelected
                            ? "text-brand-600 dark:text-brand-400 bg-brand-50/70 dark:bg-brand-950/30 font-semibold"
                            : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
                            }`}
                        >
                          {m.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : (
            <div className="inline-flex items-center gap-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-full px-4 py-2 text-xs font-medium shadow-2xs dark:shadow-none whitespace-nowrap">
              <Calendar
                className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0"
                aria-hidden="true"
              />
              <span>{activeMonth.label}</span>
            </div>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="mt-4 grid grid-cols-1 gap-2 lg:flex lg:flex-wrap lg:justify-center lg:gap-x-4 lg:gap-y-8">
        {slots.map(({ rank, item }, index) => {
          if (!item) {
            const theme = PLACEHOLDER_THEMES[(rank - 1) % PLACEHOLDER_THEMES.length];

            return (
              <div
                key={`${activeMonth.id}-placeholder-${rank}`}
                role="group"
                aria-label={`Top 10 spot ${rank}: not announced yet`}
                className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#161616] border border-white dark:border-[#161616] p-3 sm:p-4 min-w-0 lg:w-[calc((100%_-_3rem)_/_4)] lg:bg-transparent lg:dark:bg-transparent lg:border-0 lg:dark:border-0 lg:p-0 lg:rounded-none"
              >
                <div aria-hidden="true">
                  {/* Phone Placeholder (< 640px): 2 rows */}
                  <div className="sm:hidden space-y-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${theme.logoBg} ${theme.logoText}`}
                      >
                        ?
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="h-3.5 w-3/4 rounded-full bg-slate-200 dark:bg-white/15" />
                        <div className="h-2.5 w-1/2 rounded-full bg-slate-200 dark:bg-white/15" />
                      </div>
                      <div
                        className={`relative w-[72px] h-12 rounded-lg overflow-hidden bg-gradient-to-br ${theme.cover} flex items-center justify-center shrink-0`}
                      >
                        <span className="pointer-events-none absolute -top-3 -left-3 w-10 h-10 rounded-full bg-white/25 dark:bg-white/10" />
                        <span className="pointer-events-none absolute -bottom-4 -right-2 w-12 h-12 rounded-full bg-white/20 dark:bg-white/10" />
                        <span className="relative text-white text-lg font-bold select-none">
                          ?
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1.5 pt-0.5">
                      <div className="h-3 w-5/6 rounded-full bg-slate-200 dark:bg-white/15" />
                      <div className="h-3 w-2/3 rounded-full bg-slate-200 dark:bg-white/15" />
                    </div>
                  </div>

                  {/* Tablet Placeholder (640px - 1023px): single row */}
                  <div className="hidden sm:flex lg:hidden items-center gap-3.5 min-w-0">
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

                    <div className="flex items-start gap-3 mt-3 min-w-0">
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
                </div>
              </div>
            );
          }

          const rankPadded = String(item.rank).padStart(2, "0");
          const rawImage = item.coverImage || item.thumbnail;
          const hasImage = Boolean(rawImage && isAllowedImageUrl(rawImage));
          const gradientClass =
            fallbackGradients[index % fallbackGradients.length];
          const shortCountry = getShortCountryName(item.countryCode);
          const fullCountry = getCountryName(item.countryCode);

          return (
            <Link
              key={`${activeMonth.id}-${item.slug}-${item.rank}`}
              href={`/startup/${item.slug}`}
              aria-label={`Rank ${item.rank}: ${item.name}`}
              className="group block rounded-2xl sm:rounded-3xl bg-white dark:bg-[#161616] border border-white dark:border-[#161616] hover:bg-slate-50 dark:hover:bg-[#1c1c1c] hover:border-slate-50 dark:hover:border-[#1c1c1c] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 p-3 sm:p-4 min-w-0 lg:w-[calc((100%_-_3rem)_/_4)] lg:bg-transparent lg:dark:bg-transparent lg:border-0 lg:dark:border-0 lg:hover:bg-transparent lg:dark:hover:bg-transparent lg:hover:border-0 lg:dark:hover:border-0 lg:p-0 lg:rounded-none lg:focus-visible:rounded-2xl lg:focus-visible:ring-offset-2"
            >
              {/* Phone Layout (< 640px): 2 rows */}
              <div className="sm:hidden space-y-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                    {rankPadded}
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
                    <div className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                      {item.name}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 min-w-0 mt-0.5">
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
                          className="text-xs"
                        />
                        <span>{shortCountry}</span>
                      </span>
                    </div>
                  </div>
                  <div
                    className="relative w-[72px] h-12 rounded-lg overflow-hidden border border-slate-200/80 dark:border-white/10 shrink-0 shadow-2xs"
                    aria-hidden="true"
                  >
                    {hasImage ? (
                      <FittedImage
                        src={rawImage!}
                        alt={item.name}
                        sizes="72px"
                      />
                    ) : (
                      <div
                        className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${gradientClass} text-white`}
                      >
                        <ImageIcon className="w-4 h-4 opacity-90" />
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-xs leading-snug text-slate-600 dark:text-slate-400 break-words [overflow-wrap:anywhere] line-clamp-2">
                  {item.description}
                </p>
              </div>

              {/* Tablet Layout (640px - 1023px): single row */}
              <div className="hidden sm:flex lg:hidden items-center gap-3.5 min-w-0">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0 w-6">
                  {rankPadded}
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
                      sizes="(min-width: 1280px) 276px, 232px"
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

                <div className="flex items-start gap-3 mt-3 min-w-0">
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

      {/* Footer Link */}
      <div className="mt-4">
        <Link
          href="#startup-list"
          onClick={handleExploreClick}
          className="group inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-sm"
        >
          <span>Explore the startups listing</span>
          <ArrowRight
            className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
}

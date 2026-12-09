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
import { getCountryName, getShortCountryName } from "@/lib/validation";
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

export function TopTenLeaderboard({ months }: TopTenLeaderboardProps) {
  const [selectedMonthId, setSelectedMonthId] = useState<string>(
    months[0]?.id ?? ""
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

  if (months.length === 0) {
    return null;
  }

  const activeMonth =
    months.find((m) => m.id === selectedMonthId) ?? months[0];
  const hasMultipleMonths = months.length > 1;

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
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    dropdownOpen ? "rotate-180" : ""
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
                  {months.map((m) => {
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
                          className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:bg-slate-100 dark:focus-visible:bg-white/10 ${
                            isSelected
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
        {activeMonth.items.map((item, index) => {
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
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 left-2.5 rounded-full bg-black/65 text-white text-xs font-bold px-2.5 py-1 tabular-nums backdrop-blur-sm"
                  >
                    {rankPadded}
                  </span>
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

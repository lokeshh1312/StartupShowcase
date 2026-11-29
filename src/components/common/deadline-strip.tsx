// TEMPORARY: remove after the 10 Dec 2026 results announcement
"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { isPromoBannerActive, isGrantDeadlinePassed } from "@/lib/promo-banner";
import { DeadlineCountdown } from "@/components/common/deadline-countdown";

/**
 * A thin banner strip shown between the header and the hero section on the home page.
 * Before the grant deadline: shows countdown + "Submit your startup" link.
 * After the deadline (but before PROMO_BANNER_END): shows a "closed" message, no submit link.
 * After PROMO_BANNER_END or when PROMO_BANNER_ENABLED is false: not rendered.
 */
export function DeadlineStrip() {
  const [mounted, setMounted] = useState(false);
  const [active, setActive] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const update = () => {
      setActive(isPromoBannerActive());
      setClosed(isGrantDeadlinePassed());
    };
    setMounted(true);
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  // Don't render anything on the server to avoid hydration mismatch
  if (!mounted || !active) return null;

  return (
    <div
      data-testid="deadline-strip"
      className="mt-[30px] w-full bg-[#ff6600] py-2.5 px-4 sm:px-6"
    >
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 text-center">
        {closed ? (
          <DeadlineCountdown variant="strip" />
        ) : (
          <>
            <span className="text-sm sm:text-base font-semibold text-white whitespace-nowrap">
              $10,000 Grant: submissions close in
            </span>
            <DeadlineCountdown variant="strip" />
            <Link
              href="/submit"
              className="inline-flex items-center gap-1 text-sm font-bold text-[#ff6600] bg-white rounded-full px-4 py-1 hover:bg-orange-50 transition-colors whitespace-nowrap shadow-sm mt-0.5 sm:mt-0"
            >
              Submit your startup →
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

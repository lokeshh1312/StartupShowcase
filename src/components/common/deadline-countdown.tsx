// TEMPORARY: remove after the 10 Dec 2026 results announcement
"use client";

import React, { useState, useEffect, useCallback } from "react";
import { getTimeLeft } from "@/lib/promo-banner";

interface DeadlineCountdownProps {
  variant: "strip" | "popup";
  className?: string;
}

/**
 * Hydration-safe countdown timer that ticks every second.
 * Shows days/hours/minutes/seconds before the deadline,
 * and a "closed" message after.
 */
export function DeadlineCountdown({
  variant,
  className = "",
}: DeadlineCountdownProps) {
  const [mounted, setMounted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(() => getTimeLeft(new Date()));

  const tick = useCallback(() => {
    setTimeLeft(getTimeLeft(new Date()));
  }, []);

  useEffect(() => {
    setMounted(true);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [tick]);

  // SSR / first render: show placeholder to avoid hydration mismatch
  if (!mounted) {
    return (
      <div
        className={`${className}`}
        aria-hidden="true"
        data-testid="deadline-countdown-placeholder"
      >
        {variant === "strip" ? (
          <span className="text-sm font-medium opacity-80">Loading…</span>
        ) : (
          <span className="text-sm font-medium opacity-80">Loading…</span>
        )}
      </div>
    );
  }

  if (timeLeft.expired) {
    return (
      <div
        className={`${className}`}
        data-testid="deadline-countdown-closed"
        role="status"
      >
        <p
          className={
            variant === "strip"
              ? "text-sm sm:text-base font-semibold text-white"
              : "text-sm font-semibold text-[#12295c]"
          }
        >
          Grant submissions are closed. Results will be announced on 10 Dec
          2026.
        </p>
      </div>
    );
  }

  const boxes = [
    { value: timeLeft.days, label: "DAYS" },
    { value: timeLeft.hours, label: "HRS" },
    { value: timeLeft.minutes, label: "MIN" },
    { value: timeLeft.seconds, label: "SEC" },
  ];

  if (variant === "popup") {
    return (
      <div
        className={`flex items-center justify-center gap-2 sm:gap-3 ${className}`}
        data-testid="deadline-countdown-active"
        aria-label="Time remaining until grant deadline"
      >
        <span className="sr-only" aria-live="polite">
          {`${timeLeft.days} days, ${timeLeft.hours} hours, ${timeLeft.minutes} minutes remaining`}
        </span>
        {boxes.map((box) => (
          <div key={box.label} className="flex flex-col items-center">
            <span
              className="block w-[44px] sm:w-[52px] h-[38px] sm:h-[44px] rounded-lg bg-[#12295c] text-white font-bold text-lg sm:text-xl leading-[38px] sm:leading-[44px] text-center"
              style={{ fontVariantNumeric: "tabular-nums" }}
              aria-live="off"
            >
              {String(box.value).padStart(2, "0")}
            </span>
            <span className="text-[10px] sm:text-xs font-semibold text-[#12295c]/70 mt-0.5 tracking-wide">
              {box.label}
            </span>
          </div>
        ))}
      </div>
    );
  }

  // variant === "strip"
  return (
    <div
      className={`flex items-center justify-center gap-1.5 sm:gap-2 ${className}`}
      data-testid="deadline-countdown-active"
      aria-label="Time remaining until grant deadline"
    >
      <span className="sr-only" aria-live="polite">
        {`${timeLeft.days} days, ${timeLeft.hours} hours, ${timeLeft.minutes} minutes remaining`}
      </span>
      {boxes.map((box, i) => (
        <React.Fragment key={box.label}>
          <div className="flex items-center gap-0.5">
            <span
              className="inline-block w-[28px] sm:w-[32px] text-center font-bold text-base sm:text-lg text-white"
              style={{ fontVariantNumeric: "tabular-nums" }}
              aria-live="off"
            >
              {String(box.value).padStart(2, "0")}
            </span>
            <span className="text-[10px] sm:text-xs font-medium text-white/80">
              {box.label}
            </span>
          </div>
          {i < boxes.length - 1 && (
            <span
              className="text-white/50 font-light text-sm select-none"
              aria-hidden="true"
            >
              :
            </span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

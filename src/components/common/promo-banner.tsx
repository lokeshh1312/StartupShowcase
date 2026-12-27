"use client";

// TEMPORARY: remove after the 10 Jan 2027 results announcement
import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { CalendarDays, Megaphone, X } from "lucide-react";
import {
  isPromoBannerActive,
  isGrantDeadlinePassed,
  PROMO_MONTH_LABEL,
  PROMO_DEADLINE_LABEL,
  PROMO_RESULTS_LABEL,
} from "@/lib/promo-banner";

export function PromoBanner() {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const hasDismissedRef = useRef(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  const pathname = usePathname();
  const isAdmin = Boolean(pathname?.startsWith("/admin"));

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleClose = useCallback(() => {
    hasDismissedRef.current = true;
    setIsOpen(false);
    if (
      previousActiveElementRef.current &&
      typeof previousActiveElementRef.current.focus === "function"
    ) {
      previousActiveElementRef.current.focus();
    }
  }, []);

  // Broadcast visibility state so other popups never overlap PromoBanner
  useEffect(() => {
    if (!mounted) return;
    if (isOpen) {
      document.body.dataset.promoBannerOpen = "true";
    } else {
      delete document.body.dataset.promoBannerOpen;
    }
    window.dispatchEvent(
      new CustomEvent("promo-banner-visibility", {
        detail: { open: isOpen },
      })
    );
    return () => {
      delete document.body.dataset.promoBannerOpen;
    };
  }, [mounted, isOpen]);

  // Timer to open ~1.2s after mount
  useEffect(() => {
    if (!mounted || isAdmin || hasDismissedRef.current || !isPromoBannerActive()) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;

    const tryOpen = () => {
      if (!hasDismissedRef.current && isPromoBannerActive() && !isAdmin) {
        if (
          document.body.dataset.topTenPopupOpen === "true" ||
          document.querySelector('[data-testid="top-ten-submission-popup-backdrop"]') !== null
        ) {
          return;
        }

        // Session-based show rules:
        // - First load in this tab session (flag not set) → always show, set flag
        // - Subsequent loads with flag set → show only on home page "/"
        const STORAGE_KEY = "promo-banner-session-shown";
        let flagSet = false;
        try {
          flagSet = sessionStorage.getItem(STORAGE_KEY) === "1";
        } catch {
          // sessionStorage unavailable (private mode, blocked, etc.)
          // Fall through: flagSet stays false, so banner opens once
        }

        if (flagSet && pathname !== "/") {
          return;
        }

        if (!flagSet) {
          try {
            sessionStorage.setItem(STORAGE_KEY, "1");
          } catch {
            // Silently ignore — banner still opens this once
          }
        }

        previousActiveElementRef.current = document.activeElement as HTMLElement | null;
        setIsOpen(true);
      }
    };

    timer = setTimeout(tryOpen, 1200);

    const handleTopTenVisibility = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      if (detail && detail.open === false) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(tryOpen, 300);
      }
    };

    window.addEventListener("top-ten-popup-visibility", handleTopTenVisibility);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("top-ten-popup-visibility", handleTopTenVisibility);
    };
  }, [mounted, isAdmin, pathname]);

  // Lock page scroll while open and restore on close
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Focus trap and Escape key listener
  useEffect(() => {
    if (!isOpen) return;

    const focusTimer = setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
        return;
      }
      if (e.key === "Tab") {
        if (dialogRef.current) {
          const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          if (focusable.length > 0) {
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleClose]);

  if (!mounted || !isOpen || isAdmin) {
    return null;
  }

  const modalContent = (
    <div
      data-testid="promo-banner-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs transition-opacity duration-300 motion-reduce:transition-none"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Startup Showcase monthly Top 10 announcement"
        style={{
          containerType: "inline-size",
        }}
        className="relative bg-[#fcf6ef] rounded-2xl sm:rounded-3xl shadow-2xl overflow-y-auto overflow-x-hidden flex flex-col items-center justify-center text-center select-text transition-all duration-300 ease-out motion-reduce:transition-none motion-reduce:transform-none w-[92vw] max-w-[92vw] sm:max-w-none sm:w-[min(92vw,760px,calc(88vh*16/9))] lg:w-[min(92vw,980px,calc(88vh*16/9))] max-h-[88vh] aspect-auto py-7 sm:pt-[max(3.5rem,6cqw)] sm:pb-[max(2rem,4cqw)] px-3 sm:px-[3cqw]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Decorative corner graphics: soft pale-orange quarter-circles */}
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden rounded-[inherit] pointer-events-none"
        >
          <div
            aria-hidden="true"
            className="absolute -top-8 -left-8 sm:-top-[12cqw] sm:-left-[12cqw] w-24 h-24 sm:w-[28cqw] sm:h-[28cqw] rounded-full bg-[#fde3ce]/70 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -top-4 -left-4 sm:-top-[6cqw] sm:-left-[6cqw] w-16 h-16 sm:w-[18cqw] sm:h-[18cqw] rounded-full bg-[#faecd6]/60 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-8 -right-8 sm:-bottom-[12cqw] sm:-right-[12cqw] w-24 h-24 sm:w-[28cqw] sm:h-[28cqw] rounded-full bg-[#fde3ce]/70 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-4 -right-4 sm:-bottom-[6cqw] sm:-right-[6cqw] w-16 h-16 sm:w-[18cqw] sm:h-[18cqw] rounded-full bg-[#faecd6]/60 pointer-events-none"
          />
        </div>

        {/* Close button: 40x40px minimum tap target, white circle with shadow */}
        <button
          ref={closeButtonRef}
          type="button"
          onClick={handleClose}
          aria-label="Close announcement"
          className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-30 w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white text-[#12295c] shadow-md flex items-center justify-center hover:bg-slate-50 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#ff6600] cursor-pointer"
        >
          <X className="w-5 h-5" strokeWidth={2.5} />
        </button>

        {/* Center content stack */}
        <div className="w-full flex flex-col items-center justify-center z-10 gap-5 sm:gap-[1.6cqw]">
          {/* Top-right pill with calendar icon: December 2026 */}
          {/* On mobile: stacked at top, 13px. On desktop: positioned absolute top-right */}
          <div className="relative sm:absolute sm:top-[2.8cqw] sm:right-[max(7cqw,56px)] inline-flex items-center gap-1.5 sm:gap-[0.8cqw] rounded-full bg-white/90 border border-[#f3d7be] shadow-2xs font-semibold text-[#12295c] px-3 py-1 sm:px-[1.8cqw] sm:py-[0.5cqw] text-[13px] sm:text-[1.7cqw]">
            <CalendarDays className="w-3.5 h-3.5 sm:w-[2cqw] sm:h-[2cqw] text-[#ff6600] shrink-0" />
            <span>{PROMO_MONTH_LABEL}</span>
          </div>

          {/* Heading, big bold navy */}
          <h2 className="font-extrabold text-[#12295c] tracking-tight text-center text-balance text-[30px] leading-[34px] sm:text-[4cqw] sm:leading-[1.1]">
            Top 10 Startups of the month to be Shortlisted
          </h2>

          {/* Two outlined orange chips (plus closed notice after deadline) */}
          <DeadlineChips />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

// TEMPORARY: remove after the 10 Jan 2027 results announcement
/** Dynamic deadline chip that shows the deadline date and switches to "ended" on a 1s tick. */
function DeadlineChips() {
  const [closed, setClosed] = useState(() => isGrantDeadlinePassed());

  useEffect(() => {
    if (isGrantDeadlinePassed()) {
      setClosed(true);
      return;
    }

    setClosed(false);
    const id = setInterval(() => {
      if (isGrantDeadlinePassed()) {
        setClosed(true);
        clearInterval(id);
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      {closed && (
        <p className="text-center text-[#12295c] font-semibold text-[13px] sm:text-[1.6cqw] leading-snug px-2">
          Listing submissions are closed. Results will be announced on{" "}
          {PROMO_RESULTS_LABEL}.
        </p>
      )}
      <div
        data-testid="deadline-chips"
        className="flex flex-col min-[340px]:flex-row items-center justify-center w-full sm:w-auto gap-1 min-[340px]:gap-1.5 sm:gap-[1.2cqw]"
      >
        <div className="inline-flex items-center justify-center w-auto rounded-full font-semibold text-[#12295c] bg-white/70 border border-[#ff6600] text-[11px] sm:text-[1.6cqw] tracking-tight sm:tracking-normal px-2 py-1 sm:px-[1.8cqw] sm:py-[0.5cqw] gap-1 sm:gap-[0.6cqw] whitespace-nowrap shrink-0">
          <CalendarDays className="w-3 h-3 sm:w-[1.9cqw] sm:h-[1.9cqw] text-[#ff6600] shrink-0" />
          <span>
            {closed
              ? `Deadline ended: ${PROMO_DEADLINE_LABEL}`
              : `Deadline: ${PROMO_DEADLINE_LABEL}`}
          </span>
        </div>

        <div
          aria-hidden="true"
          className="hidden min-[340px]:block w-px h-4 sm:h-[2.4cqw] bg-[#ff6600]/45 shrink-0"
        />

        <div className="inline-flex items-center justify-center w-auto rounded-full font-semibold text-[#12295c] bg-white/70 border border-[#ff6600] text-[11px] sm:text-[1.6cqw] tracking-tight sm:tracking-normal px-2 py-1 sm:px-[1.8cqw] sm:py-[0.5cqw] gap-1 sm:gap-[0.6cqw] whitespace-nowrap shrink-0">
          <Megaphone className="w-3 h-3 sm:w-[1.9cqw] sm:h-[1.9cqw] text-[#ff6600] shrink-0" />
          <span className="sm:hidden">Results: {PROMO_RESULTS_LABEL}</span>
          <span className="hidden sm:inline">
            Result Announcement: {PROMO_RESULTS_LABEL}
          </span>
        </div>
      </div>
    </>
  );
}

"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Trophy, X } from "lucide-react";
import { getEasternMonthStartString } from "@/lib/dates";
import { isPromoBannerActive } from "@/lib/promo-banner";

interface TopTenSubmissionPopupProps {
  eligible: boolean;
  month: string; // "YYYY-MM-01" in fixed US Eastern Time (UTC-05:00)
}

function getStorageKey(month: string): string {
  return `top-ten-popup-shown-${month}`;
}

function isPromoBannerCurrentlyOpen(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document.body.dataset.promoBannerOpen === "true" ||
    document.querySelector('[data-testid="promo-banner-backdrop"]') !== null
  );
}

export function TopTenSubmissionPopup({
  eligible,
  month,
}: TopTenSubmissionPopupProps) {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const hasDismissedRef = useRef(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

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

  // Broadcast visibility state so PromoBanner never overlaps
  useEffect(() => {
    if (!mounted) return;
    if (isOpen) {
      document.body.dataset.topTenPopupOpen = "true";
    } else {
      delete document.body.dataset.topTenPopupOpen;
    }
    window.dispatchEvent(
      new CustomEvent("top-ten-popup-visibility", {
        detail: { open: isOpen },
      })
    );
    return () => {
      delete document.body.dataset.topTenPopupOpen;
    };
  }, [mounted, isOpen]);

  // Eligibility, session-per-month check, and coordination with PromoBanner
  useEffect(() => {
    if (!mounted || !eligible || !month || hasDismissedRef.current) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tryOpen = () => {
      if (cancelled || hasDismissedRef.current || !eligible) return;

      // Re-verify current US Eastern month in case the tab stayed open across a boundary
      if (getEasternMonthStartString(new Date()) !== month) {
        return;
      }

      // Never overlap with PromoBanner
      if (isPromoBannerCurrentlyOpen()) {
        return;
      }

      const key = getStorageKey(month);
      let alreadyShown = false;
      try {
        alreadyShown = sessionStorage.getItem(key) === "1";
      } catch {
        // sessionStorage unavailable (private mode, etc.) -> allow showing once
      }
      if (alreadyShown) {
        return;
      }

      try {
        sessionStorage.setItem(key, "1");
      } catch {
        // Silently ignore storage errors
      }

      previousActiveElementRef.current =
        document.activeElement as HTMLElement | null;
      setIsOpen(true);
    };

    const initialDelay = isPromoBannerActive() ? 1500 : 1200;
    timer = setTimeout(tryOpen, initialDelay);

    const handlePromoVisibility = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      if (detail && detail.open === false) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(tryOpen, 300);
      }
    };

    window.addEventListener("promo-banner-visibility", handlePromoVisibility);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener(
        "promo-banner-visibility",
        handlePromoVisibility
      );
    };
  }, [mounted, eligible, month]);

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
      if (e.key === "Tab" && dialogRef.current) {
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
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleClose]);

  if (!mounted || !eligible || !isOpen) {
    return null;
  }

  const modalContent = (
    <div
      data-testid="top-ten-submission-popup-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs transition-opacity duration-200 motion-reduce:transition-none"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="top-ten-popup-title"
        aria-describedby="top-ten-popup-description"
        className="relative w-full max-w-md rounded-2xl sm:rounded-3xl bg-white dark:bg-[#161616] border border-slate-200 dark:border-white/10 shadow-2xl p-6 sm:p-8 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={handleClose}
          aria-label="Close popup"
          className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-brand-900/40 flex items-center justify-center mx-auto mb-4">
          <Trophy className="w-6 h-6" aria-hidden="true" />
        </div>

        <h2
          id="top-ten-popup-title"
          className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight"
        >
          Get featured in this month&apos;s Top 10
        </h2>

        <p
          id="top-ten-popup-description"
          className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed"
        >
          Submit your startup this month for a chance to be featured in the
          monthly Top 10.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
          <Link
            href="/submit"
            onClick={handleClose}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white dark:text-[#0e0d0d] text-sm font-semibold transition-colors shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Submit your startup
          </Link>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

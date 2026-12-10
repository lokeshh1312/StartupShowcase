/**
 * Date and Time utilities for Startup Showcase
 * All database timestamps, launch months, and ranking periods use strict UTC boundaries.
 * Display formatting utilizes the visitor's locale via Intl.DateTimeFormat.
 */

export function getUtcMonthStart(dateInput: Date | string): Date {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0, 0));
}

export function getUtcMonthEnd(dateInput: Date | string): Date {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 23, 59, 59, 999));
}

export function toUtcDateString(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Return "YYYY-MM-01" for the UTC month immediately preceding `now`.
 * Keep in sync with the approval-month rule in src/server/startups.ts.
 * If the site's month boundary changes (for example to US Eastern time), change both together.
 */
export function getPreviousMonthStartString(now: Date = new Date()): string {
  const prevMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0)
  );
  return toUtcDateString(prevMonthStart);
}

const EASTERN_FIXED_OFFSET_MS = -300 * 60_000; // US Eastern Standard Time (UTC-05:00)

/**
 * Return "YYYY-MM-01" for the current calendar month in fixed US Eastern Time (UTC-05:00).
 * Matches the fixed UTC-05:00 convention used in src/lib/home-counter.ts and src/lib/promo-banner.ts.
 */
export function getEasternMonthStartString(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + EASTERN_FIXED_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

/**
 * Format a date in the visitor's locale
 */
export function formatDisplayDate(
  dateInput: Date | string | null | undefined,
  locale = "en-US",
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "";

  const defaultOptions: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...options,
  };

  return new Intl.DateTimeFormat(locale, defaultOptions).format(d);
}

/**
 * Format month and year (e.g. "October 2026") in the visitor's locale
 */
export function formatMonthYear(
  dateInput: Date | string,
  locale = "en-US"
): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "";

  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

/**
 * Format abbreviated month and 2-digit year (e.g. "Nov 26", "Oct 26")
 */
export function formatShortMonthYear(
  dateInput: Date | string,
  locale = "en-US"
): string {
  if (typeof dateInput === "string" && !dateInput.includes("-")) {
    const parts = dateInput.trim().split(/\s+/);
    if (parts.length === 2 && parts[1].length === 4) {
      return `${parts[0].slice(0, 3)} ${parts[1].slice(-2)}`;
    }
  }

  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) {
    const parts = String(dateInput).trim().split(/\s+/);
    if (parts.length === 2 && parts[1].length === 4) {
      return `${parts[0].slice(0, 3)} ${parts[1].slice(-2)}`;
    }
    return String(dateInput);
  }

  const monthShort = new Intl.DateTimeFormat(locale, {
    month: "short",
    timeZone: "UTC",
  }).format(d);

  const year2 = new Intl.DateTimeFormat(locale, {
    year: "2-digit",
    timeZone: "UTC",
  }).format(d);

  return `${monthShort} ${year2}`;
}

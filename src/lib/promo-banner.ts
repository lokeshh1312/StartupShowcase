// TEMPORARY: remove after the 10 Dec 2026 results announcement
export const PROMO_BANNER_ENABLED = true;
export const PROMO_BANNER_END = "2026-12-10T23:59:59-05:00";

// TEMPORARY: remove after the 10 Dec 2026 results announcement
export const GRANT_DEADLINE = "2026-11-30T23:59:59-05:00";

/**
 * Checks whether the promotional banner is active.
 * Returns true if PROMO_BANNER_ENABLED is true and the given date is before or equal to PROMO_BANNER_END.
 */
export function isPromoBannerActive(now: Date = new Date()): boolean {
  if (!PROMO_BANNER_ENABLED) return false;
  const endDate = new Date(PROMO_BANNER_END);
  if (isNaN(endDate.getTime())) return false;
  return now.getTime() <= endDate.getTime();
}

/**
 * Returns the time remaining until the grant deadline.
 * All values are floor-based and never negative.
 */
export function getTimeLeft(
  now: Date,
  end: Date = new Date(GRANT_DEADLINE),
): {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
} {
  const totalMs = Math.max(0, end.getTime() - now.getTime());
  const expired = totalMs === 0;

  const totalSeconds = Math.floor(totalMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { totalMs, days, hours, minutes, seconds, expired };
}

/**
 * Returns true when the current time is past the grant deadline.
 */
export function isGrantDeadlinePassed(now: Date = new Date()): boolean {
  return now.getTime() > new Date(GRANT_DEADLINE).getTime();
}

/**
 * Formats the grant deadline in both the visitor's local time zone and US Eastern.
 * If the visitor is already in US Eastern, `local` returns just the Eastern text to avoid repetition.
 */
export function formatDeadlineLocal(
  end: Date = new Date(GRANT_DEADLINE),
  locale: string = "en-US",
  timeZone?: string,
): { local: string; eastern: string } {
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
      timeZone: tz,
    }).format(end);

  const eastern = fmt("America/New_York");
  const resolvedTz =
    timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;

  // If the visitor is in US Eastern, don't repeat the same string
  if (
    resolvedTz === "America/New_York" ||
    resolvedTz === "US/Eastern"
  ) {
    return { local: eastern, eastern };
  }

  const local = fmt(resolvedTz);
  return { local, eastern };
}

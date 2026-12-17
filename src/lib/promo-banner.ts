// TEMPORARY: remove after the 10 Jan 2027 results announcement
// To update for next month's campaign, only change the constants below.
export const PROMO_BANNER_ENABLED = true;
export const GRANT_DEADLINE = "2026-12-31T23:59:59-05:00";
export const PROMO_BANNER_END = "2027-01-10T23:59:59-05:00";
export const PROMO_MONTH_LABEL = "December 2026";
export const PROMO_DEADLINE_LABEL = "31 December 2026";
export const PROMO_RESULTS_LABEL = "10 Jan 2027";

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
  end: Date = new Date(GRANT_DEADLINE)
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

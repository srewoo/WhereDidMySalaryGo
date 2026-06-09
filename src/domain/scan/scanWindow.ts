/**
 * Email scan window. The product never reads mail older than 366 days — enough
 * to detect yearly subscriptions and year-over-year price changes, while
 * keeping the privacy footprint bounded.
 */

export const MAX_SCAN_DAYS = 366;
export const MIN_SCAN_DAYS = 1;

/** Selectable presets shown in the UI. 366 is the ceiling; 30 is the default. */
export const SCAN_DAY_PRESETS = [30, 90, 180, 366] as const;
export type ScanDayPreset = (typeof SCAN_DAY_PRESETS)[number];

/**
 * Default window: 30 days. Most spending/subscription signal is recent, and a
 * smaller window means the fastest, lightest scan. Users can widen to 90/180/366
 * to catch yearly subscriptions and year-over-year price changes.
 */
export const DEFAULT_SCAN_DAYS: ScanDayPreset = 30;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Clamps any requested day count into the allowed [1, 366] range. */
export function clampScanDays(days: number): number {
  if (!Number.isFinite(days)) return DEFAULT_SCAN_DAYS;
  return Math.min(MAX_SCAN_DAYS, Math.max(MIN_SCAN_DAYS, Math.trunc(days)));
}

/** The earliest date we are allowed to read, given `now` and a window size. */
export function scanSince(now: Date, days: number): Date {
  const clamped = clampScanDays(days);
  return new Date(now.getTime() - clamped * MS_PER_DAY);
}

/** Whether an email/transaction dated `when` falls inside the scan window. */
export function isWithinScanWindow(when: Date, now: Date, days: number): boolean {
  if (when.getTime() > now.getTime()) return false; // future-dated → ignore
  return when.getTime() >= scanSince(now, days).getTime();
}

export function describeScanWindow(days: number): string {
  const clamped = clampScanDays(days);
  return `Last ${clamped} days`;
}

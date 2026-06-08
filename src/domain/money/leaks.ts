import type { Subscription } from '../types';
import { annualCost } from './subscriptions';

/** A service is "forgotten" if no related email has been seen in this many days. */
export const FORGOTTEN_THRESHOLD_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ForgottenLeak {
  readonly subscription: Subscription;
  readonly daysSinceLastSeen: number;
  readonly annualSaving: number;
}

export function daysSince(lastSeen: string, now: Date): number {
  const then = new Date(`${lastSeen}T00:00:00Z`).getTime();
  return Math.floor((now.getTime() - then) / MS_PER_DAY);
}

/** Forgotten-subscription finder (Feature 3). */
export function findForgotten(
  subs: readonly Subscription[],
  now: Date,
  thresholdDays = FORGOTTEN_THRESHOLD_DAYS,
): ForgottenLeak[] {
  return subs
    .map((subscription) => ({
      subscription,
      daysSinceLastSeen: daysSince(subscription.lastSeen, now),
      annualSaving: annualCost(subscription),
    }))
    .filter((l) => l.daysSinceLastSeen >= thresholdDays)
    .sort((a, b) => b.daysSinceLastSeen - a.daysSinceLastSeen);
}

export interface DuplicateGroup {
  readonly key: string;
  readonly subscriptions: readonly Subscription[];
  /** Saving if all but the cheapest in the group are dropped. */
  readonly annualSaving: number;
}

/**
 * Duplicate-service finder (Feature 8). Services sharing a `serviceGroup`
 * (e.g. "cloud-storage" for Google One / Dropbox / OneDrive) overlap in
 * purpose; keeping the cheapest and dropping the rest is the saving.
 */
export function findDuplicates(subs: readonly Subscription[]): DuplicateGroup[] {
  const groups = new Map<string, Subscription[]>();
  for (const sub of subs) {
    if (!sub.serviceGroup) continue;
    const list = groups.get(sub.serviceGroup) ?? [];
    list.push(sub);
    groups.set(sub.serviceGroup, list);
  }
  const result: DuplicateGroup[] = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const annuals = list.map(annualCost).sort((a, b) => a - b);
    const keepCheapest = annuals[0] ?? 0;
    const annualSaving = annuals.reduce((s, v) => s + v, 0) - keepCheapest;
    result.push({ key, subscriptions: list, annualSaving });
  }
  return result.sort((a, b) => b.annualSaving - a.annualSaving);
}

export interface PriceIncrease {
  readonly subscription: Subscription;
  readonly oldAmount: number;
  readonly newAmount: number;
  /** Fractional increase, e.g. 0.4 for +40%. */
  readonly increaseRatio: number;
}

/** Price-increase detector (Feature 7). Compares earliest vs latest price point. */
export function detectPriceIncrease(sub: Subscription): PriceIncrease | null {
  if (sub.priceHistory.length < 2) return null;
  const sorted = [...sub.priceHistory].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last || first.amount <= 0 || last.amount <= first.amount) return null;
  return {
    subscription: sub,
    oldAmount: first.amount,
    newAmount: last.amount,
    increaseRatio: (last.amount - first.amount) / first.amount,
  };
}

export function findPriceIncreases(subs: readonly Subscription[]): PriceIncrease[] {
  return subs
    .map(detectPriceIncrease)
    .filter((p): p is PriceIncrease => p !== null)
    .sort((a, b) => b.increaseRatio - a.increaseRatio);
}

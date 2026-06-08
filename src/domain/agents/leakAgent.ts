import type { Subscription } from '../types';
import { analyzeLeaks, type LeakReport } from '../money/analyze';

/**
 * Agent 5 — Money Leak.
 * Detects unused subscriptions, duplicate services, and rising prices.
 * Delegates to the already-tested `analyzeLeaks` so detection logic stays in
 * one place.
 */
export function detectLeaks(subscriptions: readonly Subscription[], now: Date): LeakReport {
  return analyzeLeaks(subscriptions, now);
}

export type { LeakReport };

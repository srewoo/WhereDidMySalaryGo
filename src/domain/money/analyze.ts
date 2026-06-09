import type { Subscription } from '../types';
import {
  findDuplicates,
  findForgotten,
  findPriceIncreases,
  type DuplicateGroup,
  type ForgottenLeak,
  type PriceIncrease,
} from './leaks';
import { annualCost, leakScore, totalAnnualCost } from './subscriptions';

export interface LeakReport {
  readonly forgotten: ForgottenLeak[];
  readonly duplicates: DuplicateGroup[];
  readonly priceIncreases: PriceIncrease[];
  readonly potentialAnnualSavings: number;
  readonly issueCount: number;
  readonly leakScore: number;
}

/** Single entry point used by the Dashboard, Leaks and Report screens. */
export function analyzeLeaks(subs: readonly Subscription[], now: Date): LeakReport {
  // Only subscriptions whose cadence was MEASURED (≥2 charges) drive savings/
  // leak figures. An "assumed" monthly cadence (a single charge of a known
  // service) could really be a yearly plan — annualising it × 12 would overstate
  // recoverable spend by up to 12×, so such subs are listed for the user
  // elsewhere but excluded from every figure computed here.
  const measured = subs.filter((s) => s.cadenceConfidence !== 'assumed');
  const forgotten = findForgotten(measured, now);
  const duplicates = findDuplicates(measured);
  const priceIncreases = findPriceIncreases(measured);

  // Sum the recoverable annual cost per subscription so a service that is BOTH
  // forgotten AND a duplicate is only counted once. Keyed by subscription id.
  const recoverable = new Map<string, number>();
  for (const f of forgotten) {
    recoverable.set(f.subscription.id, annualCost(f.subscription));
  }
  for (const group of duplicates) {
    // Within a duplicate group we keep the cheapest and recover the rest.
    const ranked = [...group.subscriptions].sort((a, b) => annualCost(a) - annualCost(b));
    for (const sub of ranked.slice(1)) {
      recoverable.set(sub.id, annualCost(sub));
    }
  }
  const forgottenAnnual = forgotten.reduce((s, f) => s + f.annualSaving, 0);
  const duplicateAnnual = duplicates.reduce((s, d) => s + d.annualSaving, 0);
  const potentialAnnualSavings = [...recoverable.values()].reduce((s, v) => s + v, 0);
  const issueCount = forgotten.length + duplicates.length + priceIncreases.length;

  const score = leakScore(
    totalAnnualCost(measured),
    { forgottenAnnual, duplicateAnnual, totalAnnual: potentialAnnualSavings },
    issueCount,
  );

  return {
    forgotten,
    duplicates,
    priceIncreases,
    potentialAnnualSavings,
    issueCount,
    leakScore: score,
  };
}

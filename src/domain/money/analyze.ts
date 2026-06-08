import type { Subscription } from '../types';
import {
  findDuplicates,
  findForgotten,
  findPriceIncreases,
  type DuplicateGroup,
  type ForgottenLeak,
  type PriceIncrease,
} from './leaks';
import { leakScore, totalAnnualCost } from './subscriptions';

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
  const forgotten = findForgotten(subs, now);
  const duplicates = findDuplicates(subs);
  const priceIncreases = findPriceIncreases(subs);

  const forgottenAnnual = forgotten.reduce((s, f) => s + f.annualSaving, 0);
  const duplicateAnnual = duplicates.reduce((s, d) => s + d.annualSaving, 0);
  const potentialAnnualSavings = forgottenAnnual + duplicateAnnual;
  const issueCount = forgotten.length + duplicates.length + priceIncreases.length;

  const score = leakScore(
    totalAnnualCost(subs),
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

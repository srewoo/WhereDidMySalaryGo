import type { Subscription } from '../types';
import type { CategorySpend } from '../../data/mock';
import { totalMonthlyCost } from '../money/subscriptions';
import { detectLeaks } from './leakAgent';

/**
 * Agent 6 — Insight Generation.
 * Produces the deterministic monthly report (the figures shown on the report
 * card). A natural-language narrative is generated separately by the AI Coach
 * using the user's BYO key.
 */
export interface MonthlyReport {
  readonly income: number;
  readonly spend: number;
  readonly subscriptionMonthly: number;
  readonly savingsRatePct: number;
  readonly biggestCategory: CategorySpend | null;
  readonly potentialAnnualSavings: number;
  readonly leakScore: number;
}

export interface ReportInput {
  readonly income: number;
  readonly spend: number;
  readonly subscriptions: readonly Subscription[];
  readonly categories: readonly CategorySpend[];
}

export function buildMonthlyReport(input: ReportInput, now: Date): MonthlyReport {
  const leaks = detectLeaks(input.subscriptions, now);
  const subscriptionMonthly = Math.round(totalMonthlyCost(input.subscriptions));
  const saved = input.income - input.spend;
  const savingsRatePct = input.income > 0 ? Math.round((saved / input.income) * 100) : 0;
  const biggestCategory =
    input.categories.length > 0
      ? [...input.categories].sort((a, b) => b.amount - a.amount)[0] ?? null
      : null;

  return {
    income: input.income,
    spend: input.spend,
    subscriptionMonthly,
    savingsRatePct,
    biggestCategory,
    potentialAnnualSavings: leaks.potentialAnnualSavings,
    leakScore: leaks.leakScore,
  };
}

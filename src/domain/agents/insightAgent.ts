import type { Subscription } from '../types';
import type { CategorySpend } from '../../data/mock';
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
  /** Current-month subscription charges (same basis as `spend`). */
  readonly subscriptionMonthly: number;
  /**
   * Savings as a % of income, or `null` when the report month has no income.
   * Null (not a fake 0%) so the UI shows "awaiting salary data" instead of a
   * misleading rate — an early-in-the-month scan often has spend but no salary.
   */
  readonly savingsRatePct: number | null;
  readonly biggestCategory: CategorySpend | null;
  readonly potentialAnnualSavings: number;
  readonly leakScore: number;
}

export interface ReportInput {
  readonly income: number;
  readonly spend: number;
  /** Current-month subscription charges (one-off `spend` excludes these). */
  readonly subscriptionsSpend: number;
  readonly subscriptions: readonly Subscription[];
  readonly categories: readonly CategorySpend[];
  /** Whether the report month actually has income — gates the savings rate. */
  readonly hasIncome?: boolean;
}

export function buildMonthlyReport(input: ReportInput, now: Date): MonthlyReport {
  const leaks = detectLeaks(input.subscriptions, now);
  // Subscriptions are money leaving the account too (`spend` holds only one-off
  // charges — recurring merchants are excluded upstream). Real savings must
  // subtract them, otherwise the rate is overstated by the subscription outflow.
  const subscriptionMonthly = input.subscriptionsSpend;
  const saved = input.income - input.spend - subscriptionMonthly;
  const hasIncome = input.hasIncome ?? input.income > 0;
  const savingsRatePct =
    hasIncome && input.income > 0 ? Math.round((saved / input.income) * 100) : null;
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

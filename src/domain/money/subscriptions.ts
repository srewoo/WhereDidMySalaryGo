import type { BillingFrequency, Subscription } from '../types';

/** How many billing charges occur per year for each frequency. */
const CHARGES_PER_YEAR: Record<BillingFrequency, number> = {
  monthly: 12,
  quarterly: 4,
  yearly: 1,
};

/** Annualised cost of a subscription, e.g. ₹649/mo → ₹7,788/yr. */
export function annualCost(sub: Subscription): number {
  return sub.amount * CHARGES_PER_YEAR[sub.frequency];
}

/** Normalised monthly cost (annual / 12) so mixed frequencies can be summed. */
export function monthlyCost(sub: Subscription): number {
  return annualCost(sub) / 12;
}

export function totalAnnualCost(subs: readonly Subscription[]): number {
  return subs.reduce((sum, s) => sum + annualCost(s), 0);
}

export function totalMonthlyCost(subs: readonly Subscription[]): number {
  return subs.reduce((sum, s) => sum + monthlyCost(s), 0);
}

export interface SavingsBreakdown {
  readonly forgottenAnnual: number;
  readonly duplicateAnnual: number;
  readonly totalAnnual: number;
}

/**
 * Money-Leak Score, 0–100 (PRD Feature 6). Higher = more leak / more to save.
 * Driven by the share of annual subscription spend that is recoverable plus a
 * fixed bump per distinct issue, so a single cheap leak still registers.
 */
export function leakScore(
  totalAnnualSubscriptionSpend: number,
  savings: SavingsBreakdown,
  issueCount: number,
): number {
  if (totalAnnualSubscriptionSpend <= 0 && issueCount === 0) return 0;
  const recoverableShare =
    totalAnnualSubscriptionSpend > 0 ? savings.totalAnnual / totalAnnualSubscriptionSpend : 0;
  const raw = recoverableShare * 70 + issueCount * 10;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

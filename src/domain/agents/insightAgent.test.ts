import { describe, expect, it } from 'vitest';
import { buildMonthlyReport } from './insightAgent';
import { makeSub } from '../../test/fixtures';
import type { CategorySpend } from '../../data/mock';

const NOW = new Date('2026-06-08T12:00:00Z');

const categories: CategorySpend[] = [
  { category: 'Food', emoji: '🍔', amount: 18400, deltaRatio: 0 },
  { category: 'Shopping', emoji: '🛍️', amount: 13600, deltaRatio: 0 },
];

describe('buildMonthlyReport', () => {
  it('should compute savings rate, biggest category and leak figures', () => {
    const report = buildMonthlyReport(
      {
        income: 100000,
        spend: 72000,
        subscriptionsSpend: 649,
        subscriptions: [makeSub({ id: 'netflix', amount: 649 })],
        categories,
      },
      NOW,
    );
    // saved = 100000 - 72000 (one-off spend) - 649 (subscription) = 27351 → 27%.
    // Subscriptions are deducted so the rate isn't overstated by recurring spend.
    expect(report.savingsRatePct).toBe(27);
    expect(report.biggestCategory?.category).toBe('Food');
    expect(report.subscriptionMonthly).toBe(649);
    expect(report.leakScore).toBeGreaterThanOrEqual(0);
    expect(report.leakScore).toBeLessThanOrEqual(100);
  });

  it('should deduct subscription cost from savings (not just one-off spend)', () => {
    // income 100k, no one-off spend, but 10k/mo of subscriptions → 90% saved,
    // NOT 100%. Guards against the headline ignoring recurring outflow.
    const report = buildMonthlyReport(
      {
        income: 100000,
        spend: 0,
        subscriptionsSpend: 10000,
        subscriptions: [
          makeSub({ id: 'big', name: 'Big', amount: 10000, frequency: 'monthly' }),
        ],
        categories: [],
      },
      NOW,
    );
    expect(report.subscriptionMonthly).toBe(10000);
    expect(report.savingsRatePct).toBe(90);
  });

  it('should report a null savings rate (not a fake 0%) when there is no income', () => {
    const report = buildMonthlyReport(
      { income: 0, spend: 0, subscriptionsSpend: 0, subscriptions: [], categories: [] },
      NOW,
    );
    expect(report.savingsRatePct).toBeNull();
    expect(report.biggestCategory).toBeNull();
  });
});

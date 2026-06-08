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
        subscriptions: [makeSub({ id: 'netflix', amount: 649 })],
        categories,
      },
      NOW,
    );
    expect(report.savingsRatePct).toBe(28);
    expect(report.biggestCategory?.category).toBe('Food');
    expect(report.subscriptionMonthly).toBe(649);
    expect(report.leakScore).toBeGreaterThanOrEqual(0);
    expect(report.leakScore).toBeLessThanOrEqual(100);
  });

  it('should handle zero income without dividing by zero', () => {
    const report = buildMonthlyReport(
      { income: 0, spend: 0, subscriptions: [], categories: [] },
      NOW,
    );
    expect(report.savingsRatePct).toBe(0);
    expect(report.biggestCategory).toBeNull();
  });
});

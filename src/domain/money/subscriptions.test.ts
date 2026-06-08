import { describe, expect, it } from 'vitest';
import { makeSub } from '../../test/fixtures';
import {
  annualCost,
  leakScore,
  monthlyCost,
  totalAnnualCost,
  totalMonthlyCost,
} from './subscriptions';

describe('annualCost', () => {
  it('should annualise a monthly plan (₹649/mo → ₹7,788/yr)', () => {
    expect(annualCost(makeSub({ amount: 649, frequency: 'monthly' }))).toBe(7788);
  });

  it('should annualise a quarterly plan', () => {
    expect(annualCost(makeSub({ amount: 300, frequency: 'quarterly' }))).toBe(1200);
  });

  it('should leave a yearly plan as-is', () => {
    expect(annualCost(makeSub({ amount: 4999, frequency: 'yearly' }))).toBe(4999);
  });
});

describe('monthlyCost', () => {
  it('should normalise a yearly plan to a monthly figure', () => {
    expect(monthlyCost(makeSub({ amount: 1200, frequency: 'yearly' }))).toBe(100);
  });
});

describe('totals', () => {
  const subs = [
    makeSub({ id: 'a', amount: 649, frequency: 'monthly' }),
    makeSub({ id: 'b', amount: 1200, frequency: 'yearly' }),
  ];

  it('should sum annual cost across mixed frequencies', () => {
    expect(totalAnnualCost(subs)).toBe(7788 + 1200);
  });

  it('should sum normalised monthly cost', () => {
    expect(totalMonthlyCost(subs)).toBeCloseTo(649 + 100, 5);
  });

  it('should return 0 for an empty list', () => {
    expect(totalAnnualCost([])).toBe(0);
  });
});

describe('leakScore', () => {
  it('should be 0 when there is nothing to save and no issues', () => {
    expect(leakScore(10000, { forgottenAnnual: 0, duplicateAnnual: 0, totalAnnual: 0 }, 0)).toBe(0);
  });

  it('should be 0 with no spend and no issues', () => {
    expect(leakScore(0, { forgottenAnnual: 0, duplicateAnnual: 0, totalAnnual: 0 }, 0)).toBe(0);
  });

  it('should rise with recoverable share and issue count', () => {
    const low = leakScore(
      10000,
      { forgottenAnnual: 1000, duplicateAnnual: 0, totalAnnual: 1000 },
      1,
    );
    const high = leakScore(
      10000,
      { forgottenAnnual: 5000, duplicateAnnual: 0, totalAnnual: 5000 },
      3,
    );
    expect(high).toBeGreaterThan(low);
  });

  it('should clamp to a maximum of 100', () => {
    const score = leakScore(
      1000,
      { forgottenAnnual: 5000, duplicateAnnual: 5000, totalAnnual: 10000 },
      20,
    );
    expect(score).toBe(100);
  });

  it('should never go below 0', () => {
    expect(leakScore(1000, { forgottenAnnual: 0, duplicateAnnual: 0, totalAnnual: 0 }, 0)).toBe(0);
  });
});

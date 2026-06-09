import { describe, expect, it } from 'vitest';
import { makeSub } from '../../test/fixtures';
import { analyzeLeaks } from './analyze';

const NOW = new Date('2026-06-08T12:00:00Z');

describe('analyzeLeaks', () => {
  it('should combine forgotten, duplicate and price-increase findings', () => {
    const subs = [
      makeSub({
        id: 'audible',
        name: 'Audible',
        lastSeen: '2026-02-01',
        amount: 199,
        frequency: 'monthly',
      }),
      makeSub({
        id: 'gone',
        name: 'Google One',
        serviceGroup: 'cloud-storage',
        amount: 130,
        frequency: 'monthly',
      }),
      makeSub({
        id: 'drop',
        name: 'Dropbox',
        serviceGroup: 'cloud-storage',
        amount: 100,
        frequency: 'monthly',
      }),
      makeSub({
        id: 'canva',
        name: 'Canva',
        lastSeen: '2026-06-01',
        priceHistory: [
          { date: '2026-01-01', amount: 499 },
          { date: '2026-06-01', amount: 699 },
        ],
      }),
    ];
    const report = analyzeLeaks(subs, NOW);

    expect(report.forgotten).toHaveLength(1);
    expect(report.duplicates).toHaveLength(1);
    expect(report.priceIncreases).toHaveLength(1);
    expect(report.issueCount).toBe(3);
    expect(report.potentialAnnualSavings).toBeGreaterThan(0);
    expect(report.leakScore).toBeGreaterThan(0);
    expect(report.leakScore).toBeLessThanOrEqual(100);
  });

  it('should not double-count a sub that is both forgotten and a duplicate', () => {
    // Two cloud-storage subs (duplicate group). The pricier one is also stale
    // (forgotten). Its annual cost must be counted ONCE, not in both buckets.
    const subs = [
      makeSub({
        id: 'gone',
        name: 'Google One',
        serviceGroup: 'cloud-storage',
        amount: 130,
        frequency: 'monthly',
        lastSeen: '2026-01-01', // stale → forgotten
      }),
      makeSub({
        id: 'drop',
        name: 'Dropbox',
        serviceGroup: 'cloud-storage',
        amount: 100,
        frequency: 'monthly',
        lastSeen: '2026-06-05', // fresh → cheapest, kept
      }),
    ];
    const report = analyzeLeaks(subs, NOW);
    // Google One is the forgotten one AND the non-cheapest duplicate. Recover its
    // annual cost (130 × 12 = 1560) exactly once — not 1560 (forgotten) + 1560 (dup).
    expect(report.forgotten.map((f) => f.subscription.id)).toEqual(['gone']);
    expect(report.duplicates).toHaveLength(1);
    expect(report.potentialAnnualSavings).toBe(130 * 12);
  });

  it('should exclude assumed-cadence subs from savings/leak figures', () => {
    // A single-charge known service with an ASSUMED monthly cadence, stale enough
    // to look "forgotten". Annualising it × 12 would overstate savings if it is
    // really a yearly plan, so it must not drive any leak figure.
    const subs = [
      makeSub({
        id: 'adobe',
        name: 'Adobe',
        amount: 6000,
        frequency: 'monthly',
        cadenceConfidence: 'assumed',
        lastSeen: '2026-01-01',
      }),
    ];
    const report = analyzeLeaks(subs, NOW);
    expect(report.forgotten).toHaveLength(0);
    expect(report.potentialAnnualSavings).toBe(0);
    expect(report.leakScore).toBe(0);
  });

  it('should still flag a MEASURED forgotten sub', () => {
    const subs = [
      makeSub({
        id: 'audible',
        name: 'Audible',
        amount: 199,
        frequency: 'monthly',
        cadenceConfidence: 'measured',
        lastSeen: '2026-01-01',
      }),
    ];
    const report = analyzeLeaks(subs, NOW);
    expect(report.forgotten).toHaveLength(1);
    expect(report.potentialAnnualSavings).toBe(199 * 12);
  });

  it('should be a clean zero report when there are no leaks', () => {
    const subs = [makeSub({ id: 'netflix', lastSeen: '2026-06-05' })];
    const report = analyzeLeaks(subs, NOW);
    expect(report.issueCount).toBe(0);
    expect(report.potentialAnnualSavings).toBe(0);
    expect(report.leakScore).toBe(0);
  });
});

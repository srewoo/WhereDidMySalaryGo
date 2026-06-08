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

  it('should be a clean zero report when there are no leaks', () => {
    const subs = [makeSub({ id: 'netflix', lastSeen: '2026-06-05' })];
    const report = analyzeLeaks(subs, NOW);
    expect(report.issueCount).toBe(0);
    expect(report.potentialAnnualSavings).toBe(0);
    expect(report.leakScore).toBe(0);
  });
});

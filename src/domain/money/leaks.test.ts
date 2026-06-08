import { describe, expect, it } from 'vitest';
import { makeSub } from '../../test/fixtures';
import {
  daysSince,
  detectPriceIncrease,
  findDuplicates,
  findForgotten,
  findPriceIncreases,
} from './leaks';

const NOW = new Date('2026-06-08T12:00:00Z');

describe('daysSince', () => {
  it('should count whole days since a date', () => {
    expect(daysSince('2026-06-01', NOW)).toBe(7);
  });
});

describe('findForgotten', () => {
  it('should flag subscriptions unseen beyond the threshold', () => {
    const subs = [
      makeSub({ id: 'audible', name: 'Audible', lastSeen: '2026-02-01', amount: 199 }),
      makeSub({ id: 'netflix', name: 'Netflix', lastSeen: '2026-06-01' }),
    ];
    const forgotten = findForgotten(subs, NOW);
    expect(forgotten).toHaveLength(1);
    expect(forgotten[0]!.subscription.name).toBe('Audible');
    expect(forgotten[0]!.annualSaving).toBe(199 * 12);
  });

  it('should sort most-stale first', () => {
    const subs = [
      makeSub({ id: 'a', lastSeen: '2026-01-01' }),
      makeSub({ id: 'b', lastSeen: '2025-06-01' }),
    ];
    const forgotten = findForgotten(subs, NOW);
    expect(forgotten.map((f) => f.subscription.id)).toEqual(['b', 'a']);
  });

  it('should respect a custom threshold', () => {
    const subs = [makeSub({ lastSeen: '2026-05-01' })]; // ~38 days
    expect(findForgotten(subs, NOW, 30)).toHaveLength(1);
    expect(findForgotten(subs, NOW, 90)).toHaveLength(0);
  });
});

describe('findDuplicates', () => {
  it('should group services sharing a serviceGroup and price the saving', () => {
    const subs = [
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
        amount: 1200,
        frequency: 'yearly',
      }),
      makeSub({
        id: 'one',
        name: 'OneDrive',
        serviceGroup: 'cloud-storage',
        amount: 200,
        frequency: 'monthly',
      }),
      makeSub({ id: 'nflx', name: 'Netflix' }),
    ];
    const dups = findDuplicates(subs);
    expect(dups).toHaveLength(1);
    const group = dups[0]!;
    expect(group.key).toBe('cloud-storage');
    expect(group.subscriptions).toHaveLength(3);
    // annuals: 1560, 1200, 2400 → keep cheapest 1200 → save 1560 + 2400
    expect(group.annualSaving).toBe(1560 + 2400);
  });

  it('should ignore singletons and ungrouped subs', () => {
    const subs = [makeSub({ id: 'a', serviceGroup: 'vpn' }), makeSub({ id: 'b' })];
    expect(findDuplicates(subs)).toHaveLength(0);
  });
});

describe('detectPriceIncrease / findPriceIncreases', () => {
  it('should detect a +40% Canva increase from price history', () => {
    const canva = makeSub({
      id: 'canva',
      name: 'Canva',
      priceHistory: [
        { date: '2026-01-01', amount: 499 },
        { date: '2026-06-01', amount: 699 },
      ],
    });
    const inc = detectPriceIncrease(canva);
    expect(inc).not.toBeNull();
    expect(inc!.oldAmount).toBe(499);
    expect(inc!.newAmount).toBe(699);
    expect(inc!.increaseRatio).toBeCloseTo(0.401, 2);
  });

  it('should return null with fewer than two price points', () => {
    expect(
      detectPriceIncrease(makeSub({ priceHistory: [{ date: '2026-01-01', amount: 499 }] })),
    ).toBeNull();
  });

  it('should return null when price did not rise', () => {
    const flat = makeSub({
      priceHistory: [
        { date: '2026-01-01', amount: 499 },
        { date: '2026-06-01', amount: 499 },
      ],
    });
    expect(detectPriceIncrease(flat)).toBeNull();
  });

  it('should sort increases largest-first', () => {
    const subs = [
      makeSub({
        id: 'small',
        priceHistory: [
          { date: '2026-01-01', amount: 100 },
          { date: '2026-06-01', amount: 110 },
        ],
      }),
      makeSub({
        id: 'big',
        priceHistory: [
          { date: '2026-01-01', amount: 100 },
          { date: '2026-06-01', amount: 200 },
        ],
      }),
    ];
    expect(findPriceIncreases(subs).map((p) => p.subscription.id)).toEqual(['big', 'small']);
  });
});

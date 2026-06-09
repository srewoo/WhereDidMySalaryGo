import { describe, expect, it } from 'vitest';
import { classifyFrequency, detectSubscriptions } from './subscriptionAgent';
import type { CategorizedTransaction } from './types';

function txn(over: Partial<CategorizedTransaction>): CategorizedTransaction {
  return {
    id: 'e',
    emailId: 'e',
    merchant: 'Netflix',
    category: 'Shopping',
    amount: 649,
    currency: 'INR',
    date: '2026-06-01',
    ...over,
  };
}

describe('classifyFrequency', () => {
  it('should map ~30 days to monthly', () => expect(classifyFrequency(30)).toBe('monthly'));
  it('should map ~90 days to quarterly', () => expect(classifyFrequency(91)).toBe('quarterly'));
  it('should map ~365 days to yearly', () => expect(classifyFrequency(365)).toBe('yearly'));
  it('should return null for irregular gaps', () => expect(classifyFrequency(10)).toBeNull());
});

describe('detectSubscriptions', () => {
  it('should detect a monthly subscription from two charges ~30 days apart', () => {
    const subs = detectSubscriptions([
      txn({ id: 'a', date: '2026-05-01' }),
      txn({ id: 'b', date: '2026-06-01' }),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0]!.frequency).toBe('monthly');
    expect(subs[0]!.name).toBe('Netflix');
  });

  it('should treat a known subscription with a single charge as monthly', () => {
    const subs = detectSubscriptions([txn({ merchant: 'Spotify' })]);
    expect(subs).toHaveLength(1);
    expect(subs[0]!.frequency).toBe('monthly');
  });

  it('should mark a single-charge known sub as ASSUMED cadence (not measured)', () => {
    const subs = detectSubscriptions([txn({ merchant: 'Spotify' })]);
    expect(subs[0]!.cadenceConfidence).toBe('assumed');
  });

  it('should mark a cadence MEASURED from two real charges', () => {
    const subs = detectSubscriptions([
      txn({ id: 'a', date: '2026-05-01' }),
      txn({ id: 'b', date: '2026-06-01' }),
    ]);
    expect(subs[0]!.cadenceConfidence).toBe('measured');
  });

  it('should not treat an unknown single one-off charge as a subscription', () => {
    expect(detectSubscriptions([txn({ merchant: 'Random Cafe' })])).toHaveLength(0);
  });

  it('should NOT call two retail (Shopping) orders ~30 days apart a subscription', () => {
    const subs = detectSubscriptions([
      txn({ id: 'a', merchant: 'Amazon', category: 'Shopping', date: '2026-05-04', amount: 1200 }),
      txn({ id: 'b', merchant: 'Amazon', category: 'Shopping', date: '2026-06-03', amount: 2300 }),
    ]);
    expect(subs).toHaveLength(0);
  });

  it('should infer a subscription for three retail charges with a steady cadence', () => {
    const subs = detectSubscriptions([
      txn({ id: 'a', merchant: 'BoxClub', category: 'Shopping', date: '2026-04-01', amount: 500 }),
      txn({ id: 'b', merchant: 'BoxClub', category: 'Shopping', date: '2026-05-01', amount: 500 }),
      txn({ id: 'c', merchant: 'BoxClub', category: 'Shopping', date: '2026-06-01', amount: 500 }),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0]!.frequency).toBe('monthly');
  });

  it('should tag cloud-storage services with a service group for dedup', () => {
    const subs = detectSubscriptions([txn({ merchant: 'Google One', category: 'Electronics' })]);
    expect(subs[0]!.serviceGroup).toBe('cloud-storage');
  });

  it('should capture price history across charges', () => {
    const subs = detectSubscriptions([
      txn({ id: 'a', merchant: 'Canva', date: '2026-01-01', amount: 499 }),
      txn({ id: 'b', merchant: 'Canva', date: '2026-02-01', amount: 699 }),
    ]);
    expect(subs[0]!.priceHistory).toEqual([
      { date: '2026-01-01', amount: 499 },
      { date: '2026-02-01', amount: 699 },
    ]);
  });
});

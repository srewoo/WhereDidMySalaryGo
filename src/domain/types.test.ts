import { describe, expect, it } from 'vitest';
import { subscriptionSchema, transactionSchema, categorySchema } from './types';

describe('subscriptionSchema', () => {
  const base = {
    id: 'netflix',
    name: 'Netflix',
    category: 'Entertainment',
    amount: 649,
    frequency: 'monthly',
    lastSeen: '2026-06-01',
  };

  it('should parse a valid subscription and apply defaults', () => {
    const sub = subscriptionSchema.parse(base);
    expect(sub.currency).toBe('INR');
    expect(sub.priceHistory).toEqual([]);
  });

  it('should reject a negative amount', () => {
    expect(subscriptionSchema.safeParse({ ...base, amount: -1 }).success).toBe(false);
  });

  it('should reject an unknown category', () => {
    expect(subscriptionSchema.safeParse({ ...base, category: 'Crypto' }).success).toBe(false);
  });

  it('should reject a malformed date', () => {
    expect(subscriptionSchema.safeParse({ ...base, lastSeen: '01-06-2026' }).success).toBe(false);
  });

  it('should accept a price history with valid points', () => {
    const sub = subscriptionSchema.parse({
      ...base,
      priceHistory: [{ date: '2026-01-01', amount: 499 }],
    });
    expect(sub.priceHistory).toHaveLength(1);
  });
});

describe('transactionSchema', () => {
  it('should parse a valid transaction', () => {
    const txn = transactionSchema.parse({
      id: 't1',
      merchant: 'Swiggy',
      category: 'Food',
      amount: 480,
      date: '2026-06-02',
    });
    expect(txn.currency).toBe('INR');
  });
});

describe('categorySchema', () => {
  it('should accept all ten PRD categories', () => {
    for (const c of [
      'Food',
      'Shopping',
      'Travel',
      'Entertainment',
      'Software',
      'Education',
      'Utilities',
      'Healthcare',
      'Transportation',
      'Housing',
    ]) {
      expect(categorySchema.safeParse(c).success).toBe(true);
    }
  });
});

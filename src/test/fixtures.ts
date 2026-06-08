import type { Subscription } from '../domain/types';

/** Builds a subscription with sensible defaults; override per test. */
export function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub-1',
    name: 'Netflix',
    category: 'Entertainment',
    amount: 649,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-06-01',
    priceHistory: [],
    ...overrides,
  };
}

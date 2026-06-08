import { describe, expect, it } from 'vitest';
import { categorizeTransactions, classifyCategory } from './categoryAgent';
import type { ExtractedTransaction } from './types';

describe('classifyCategory', () => {
  it.each([
    ['Swiggy', 'Food'],
    ['Amazon', 'Shopping'],
    ['Uber', 'Transportation'],
    ['Netflix', 'Entertainment'],
    ['ChatGPT', 'Software'],
    ['Coursera', 'Education'],
    ['Airtel', 'Utilities'],
    ['Apollo Pharmacy', 'Healthcare'],
    ['MakeMyTrip', 'Travel'],
  ] as const)('should map %s → %s', (merchant, expected) => {
    expect(classifyCategory(merchant)).toBe(expected);
  });

  it('should default unknown merchants to Shopping', () => {
    expect(classifyCategory('Some Random Store')).toBe('Shopping');
  });
});

describe('categorizeTransactions', () => {
  const txn = (over: Partial<ExtractedTransaction>): ExtractedTransaction => ({
    emailId: 'e',
    merchant: 'Swiggy',
    amount: 480,
    currency: 'INR',
    date: '2026-06-01',
    kind: 'expense',
    ...over,
  });

  it('should assign a category and carry the email id', () => {
    const [t] = categorizeTransactions([txn({})]);
    expect(t).toMatchObject({ category: 'Food', emailId: 'e', id: 'e' });
  });

  it('should exclude income transactions', () => {
    expect(categorizeTransactions([txn({ kind: 'income', merchant: 'Acme Corp' })])).toHaveLength(0);
  });
});

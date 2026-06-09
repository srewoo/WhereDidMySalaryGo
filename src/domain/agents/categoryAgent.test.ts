import { describe, expect, it } from 'vitest';
import { categorizeTransactions, classifyCategory } from './categoryAgent';
import type { ExtractedTransaction } from './types';

describe('classifyCategory', () => {
  it.each([
    ['Swiggy', 'Food'],
    ['Amazon', 'Shopping'],
    ['Croma', 'Electronics'],
    ['Airtel', 'Utility Bills'],
    ['Bajaj Finserv EMI', 'EMIs'],
    ['MakeMyTrip', 'Travel'],
    ['Uber', 'Travel'],
  ] as const)('should map %s → %s', (merchant, expected) => {
    expect(classifyCategory(merchant)).toBe(expected);
  });

  it('should default unknown merchants to Other (not Shopping)', () => {
    // "...Store" would match the Shopping needle, so use a name with no retail
    // keyword to exercise the true catch-all.
    expect(classifyCategory('Some Random Vendor')).toBe('Other');
  });

  it.each([
    ['Netflix', 'Entertainment'],
    ['Spotify Premium', 'Entertainment'],
    ['Star Health Insurance', 'Insurance'],
    ['Apollo Pharmacy', 'Healthcare'],
    ['Udemy course fee', 'Education'],
    ['House Rent payment to landlord', 'Rent'],
  ] as const)('should map %s → %s (new categories)', (merchant, expected) => {
    expect(classifyCategory(merchant)).toBe(expected);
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

  it('should tag an EMI from the subject even when the bank name is not an EMI keyword', () => {
    // Sender-derived merchant "Hdfc" matches no EMI keyword, but the subject does.
    const [t] = categorizeTransactions([
      txn({
        merchant: 'Hdfc',
        amount: 45000,
        description: 'Your EMI of Rs 45,000 has been debited for loan account XXXX',
      }),
    ]);
    expect(t?.category).toBe('EMIs');
  });

  it('should still fall back to Shopping when neither merchant nor text matches', () => {
    const [t] = categorizeTransactions([
      txn({ merchant: 'Some Store', description: 'Order confirmed, total paid' }),
    ]);
    expect(t?.category).toBe('Shopping');
  });
});

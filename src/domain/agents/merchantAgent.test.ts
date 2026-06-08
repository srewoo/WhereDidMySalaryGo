import { describe, expect, it } from 'vitest';
import { extractAmount, extractTransactions, merchantFromSender } from './merchantAgent';
import type { CandidateEmail } from './types';

describe('extractAmount', () => {
  it('should parse a rupee amount with comma and decimals', () => {
    expect(extractAmount('Paid ₹1,234.50 to merchant')).toEqual({ amount: 1234.5, currency: 'INR' });
  });

  it('should handle Rs. and INR prefixes', () => {
    expect(extractAmount('Total Rs. 649')).toEqual({ amount: 649, currency: 'INR' });
    expect(extractAmount('Amount INR 1200')).toEqual({ amount: 1200, currency: 'INR' });
  });

  it('should parse USD', () => {
    expect(extractAmount('Charged $9.99')).toEqual({ amount: 9.99, currency: 'USD' });
  });

  it('should pick the largest amount (the total)', () => {
    expect(extractAmount('Item ₹100, tax ₹18, total ₹118')!.amount).toBe(118);
  });

  it('should return null when there is no amount', () => {
    expect(extractAmount('no money here')).toBeNull();
  });
});

describe('merchantFromSender', () => {
  it('should use a clean display name', () => {
    expect(merchantFromSender('Netflix <info@netflix.com>')).toBe('Netflix');
  });

  it('should derive from the domain when display name is absent', () => {
    expect(merchantFromSender('no-reply@account.netflix.com')).toBe('Netflix');
  });

  it('should ignore generic local parts', () => {
    expect(merchantFromSender('billing@swiggy.in')).toBe('Swiggy');
  });
});

describe('extractTransactions', () => {
  const candidate = (over: Partial<CandidateEmail>): CandidateEmail => ({
    id: 'e',
    from: 'info@netflix.com',
    subject: 'Receipt',
    snippet: '₹649',
    date: '2026-06-01',
    kind: 'expense',
    signal: 'x',
    ...over,
  });

  it('should produce a structured transaction', () => {
    const [t] = extractTransactions([candidate({})]);
    expect(t).toMatchObject({ merchant: 'Netflix', amount: 649, currency: 'INR', kind: 'expense' });
  });

  it('should drop emails with no parseable amount', () => {
    expect(extractTransactions([candidate({ subject: 'hi', snippet: 'no amount' })])).toHaveLength(0);
  });

  it('should ignore promo "save ₹500 off" amounts (not a charge)', () => {
    expect(
      extractTransactions([candidate({ subject: 'Save ₹500 off your next order', snippet: 'Use code SAVE' })]),
    ).toHaveLength(0);
  });

  it('should ignore refund/reversal emails', () => {
    expect(
      extractTransactions([candidate({ subject: 'Refund processed', snippet: '₹649 refunded to you' })]),
    ).toHaveLength(0);
  });
});

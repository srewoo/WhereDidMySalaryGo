import { describe, expect, it } from 'vitest';
import {
  extractAmount,
  extractTransactions,
  isBankMerchant,
  merchantFromAlert,
  merchantFromSender,
  resolveMerchant,
} from './merchantAgent';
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

  it('should pick the amount next to a payment keyword (the total)', () => {
    expect(extractAmount('Item ₹100, tax ₹18, total ₹118')!.amount).toBe(118);
  });

  it('should prefer the paid amount over a larger credit-limit number', () => {
    // The biggest ₹ value is the credit limit (no payment word); the real charge
    // is next to "paid".
    expect(
      extractAmount('Available limit ₹2,40,000. You paid ₹649 to the store.')!.amount,
    ).toBe(649);
  });

  it('should ignore amounts with no payment context (cart values, offers, limits)', () => {
    expect(extractAmount('₹100 ₹250 ₹80')).toBeNull();
    expect(extractAmount('Items worth ₹2,40,000 are in your cart')).toBeNull();
  });

  it('should read an income amount when a credited/salary word is near it', () => {
    expect(extractAmount('Salary of ₹1,00,000 credited')!.amount).toBe(100000);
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

  it('should fall back to "Unknown" when there is no parseable sender', () => {
    expect(merchantFromSender('not-an-email-address')).toBe('Unknown');
  });
});

describe('merchantFromAlert / resolveMerchant', () => {
  it('should pull the merchant a bank alert names in its text', () => {
    expect(merchantFromAlert('INR 450 debited at Swiggy on 09-Jun')).toBe('Swiggy');
    expect(merchantFromAlert('Rs 1200 paid to Amazon via UPI')).toBe('Amazon');
  });

  it('should return null when no merchant is named', () => {
    expect(merchantFromAlert('INR 450 debited from your account')).toBeNull();
  });

  it('should prefer the alert merchant over the bank sender', () => {
    expect(
      resolveMerchant('alerts@hdfcbank.net', 'INR 450 debited at Swiggy on 09-Jun'),
    ).toBe('Swiggy');
  });

  it('should use the sender for a normal merchant receipt', () => {
    expect(resolveMerchant('Netflix <info@netflix.com>', 'You paid ₹649')).toBe('Netflix');
  });

  it('should know which merchant names look like banks', () => {
    expect(isBankMerchant('Hdfcbank')).toBe(true);
    expect(isBankMerchant('Swiggy')).toBe(false);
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

  it('should ignore bank/card statement emails (not a single purchase)', () => {
    expect(
      extractTransactions([
        candidate({ subject: 'Your card statement', snippet: 'Total amount due ₹27,23,309' }),
      ]),
    ).toHaveLength(0);
  });

  it('should drop an implausibly large single expense (over the cap)', () => {
    expect(
      extractTransactions([candidate({ subject: 'Order', snippet: 'You paid ₹5,00,000' })]),
    ).toHaveLength(0);
  });

  it('should keep a real EMI charge even when a footer mentions "statement"', () => {
    // The amount + EMI intent are in the head; "view your statement" is footer
    // boilerplate that must NOT veto the charge now that we read full bodies.
    const [t] = extractTransactions([
      candidate({
        subject: 'EMI debited',
        snippet:
          'Your EMI of Rs 45,000 has been debited. ' +
          'x'.repeat(400) +
          ' To view your statement and available balance, log in.',
        from: 'alerts@hdfcbank.net',
        kind: 'expense',
      }),
    ]);
    expect(t?.amount).toBe(45000);
  });

  it('should keep a large salary credit (income is not capped)', () => {
    const [t] = extractTransactions([
      candidate({ kind: 'income', subject: 'Salary', snippet: 'credited ₹12,00,000', from: 'payroll@acme.com' }),
    ]);
    expect(t?.amount).toBe(1200000);
  });
});

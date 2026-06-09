import { describe, expect, it } from 'vitest';
import { discoverFinancialEmails } from './discoveryAgent';
import type { RawEmail } from './types';

function email(over: Partial<RawEmail>): RawEmail {
  return {
    id: 'e1',
    from: 'someone@example.com',
    subject: 'Hello',
    snippet: 'Just saying hi',
    date: '2026-06-01',
    ...over,
  };
}

describe('discoverFinancialEmails', () => {
  it('should keep a receipt as an expense', () => {
    const out = discoverFinancialEmails([
      email({ id: 'r', subject: 'Your Netflix receipt', from: 'info@netflix.com' }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('expense');
  });

  it('should keep a salary credit as income', () => {
    const out = discoverFinancialEmails([
      email({ id: 's', subject: 'Salary credited to your account', snippet: '₹1,00,000' }),
    ]);
    expect(out[0]!.kind).toBe('income');
  });

  it('should keep an amount from a billing-style sender (no keyword)', () => {
    const out = discoverFinancialEmails([
      email({ id: 'b', from: 'no-reply@swiggy.in', subject: 'Delivered', snippet: '₹480' }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.signal).toBe('amount+sender');
  });

  it('should drop unrelated newsletters', () => {
    const out = discoverFinancialEmails([
      email({ id: 'n', subject: 'Our weekly newsletter', from: 'news@blog.com', snippet: 'Top stories' }),
    ]);
    expect(out).toHaveLength(0);
  });

  it('should NOT classify a bare "credited" refund as income', () => {
    const out = discoverFinancialEmails([
      email({ id: 'rf', subject: 'Refund processed', from: 'no-reply@amazon.in', snippet: '₹500 credited to your account' }),
    ]);
    expect(out.every((e) => e.kind !== 'income')).toBe(true);
  });

  it('should treat a bank credit alert (no "salary" word) as income', () => {
    const out = discoverFinancialEmails([
      email({
        id: 'c',
        subject: 'Transaction alert',
        from: 'alerts@hdfcbank.net',
        snippet: 'Your account has been credited with INR 1,00,000',
      }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('income');
    expect(out[0]!.signal).toBe('credit-alert');
  });

  it('should treat a bank debit alert as expense', () => {
    const out = discoverFinancialEmails([
      email({
        id: 'd',
        subject: 'Transaction alert',
        from: 'alerts@hdfcbank.net',
        snippet: 'INR 450 has been debited from your account at Swiggy',
      }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('expense');
  });

  it('should not call a cashback credit income', () => {
    const out = discoverFinancialEmails([
      email({
        id: 'cb',
        subject: 'You earned cashback',
        from: 'no-reply@cred.club',
        snippet: '₹50 cashback credited to your account',
      }),
    ]);
    expect(out.every((e) => e.kind !== 'income')).toBe(true);
  });
});

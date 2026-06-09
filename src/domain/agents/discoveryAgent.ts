import type { CandidateEmail, RawEmail } from './types';

/**
 * Agent 1 — Email Discovery.
 * Scans the inbox and keeps only financially-relevant emails (receipts,
 * invoices, renewals, payment confirmations, salary credits). Deterministic
 * keyword/sender heuristics — no LLM, so it is cheap and predictable.
 */

const EXPENSE_KEYWORDS = [
  'receipt',
  'invoice',
  'payment',
  'order',
  'subscription',
  'renewal',
  'renewed',
  'paid',
  'transaction',
  'bill',
  'charged',
  'your order',
  'tax invoice',
  // Bank/card debit-alert phrasing ("₹450 debited", "spent on your card").
  'debited',
  'spent',
  'withdrawn',
  'used to make a payment',
  'was used at',
  'used on your',
];

// Explicit payroll language is always income.
const INCOME_KEYWORDS = ['salary', 'payslip', 'payroll'];

// Bank credit-alert phrasing ("has been credited with", "amount deposited").
// On its own "credited" is ambiguous (refunds say it too), so the income path
// also requires the email NOT be a refund/cashback/reversal (REFUND_RE below).
const CREDIT_ALERT_RE = /\b(credited|deposited|received in your account)\b/i;

// Money-back language that looks like a credit but is NOT income.
const REFUND_RE = /\b(refund|refunded|reversal|reversed|cashback|moneyback|wallet)\b/i;

/** Senders that are almost always financial even without keywords. */
const FINANCIAL_SENDER_HINTS = [
  'no-reply',
  'noreply',
  'billing',
  'receipts',
  'payments',
  'invoice',
  'orders',
];

const CURRENCY_RE = /(?:₹|rs\.?|inr|\$|usd|€|£)\s?\d/i;

/**
 * Terms used to pre-filter mail AT THE PROVIDER (e.g. Gmail `q=`), so a scan
 * downloads only likely-financial emails instead of the whole inbox. Keep this
 * broad enough that the client-side Discovery pass below rarely loses a real
 * receipt — it is a recall net, not the final filter.
 */
export const FINANCIAL_QUERY_TERMS: readonly string[] = [
  'receipt',
  'invoice',
  'payment',
  'order',
  'subscription',
  'renewal',
  'paid',
  'transaction',
  'bill',
  'charged',
  'debited',
  'credited',
  'spent',
  'salary',
  'payslip',
  'payroll',
  'statement',
  'purchase',
  'deposited',
];

function haystack(email: RawEmail): string {
  return `${email.subject} ${email.snippet} ${email.from}`.toLowerCase();
}

function matchesAny(text: string, words: readonly string[]): boolean {
  return words.some((w) => text.includes(w));
}

export function discoverFinancialEmails(emails: readonly RawEmail[]): CandidateEmail[] {
  const candidates: CandidateEmail[] = [];
  for (const email of emails) {
    const text = haystack(email);
    const hasAmount = CURRENCY_RE.test(`${email.subject} ${email.snippet}`);
    const isRefundish = REFUND_RE.test(text);

    // Income: explicit payroll language, OR a bank credit alert that is clearly
    // not a refund/cashback. A wrongly-included credit (e.g. a stray "credited")
    // is still dropped later if it carries refund language or no real amount.
    if (matchesAny(text, INCOME_KEYWORDS)) {
      candidates.push({ ...email, kind: 'income', signal: 'income-keyword' });
      continue;
    }
    if (CREDIT_ALERT_RE.test(text) && !isRefundish) {
      candidates.push({ ...email, kind: 'income', signal: 'credit-alert' });
      continue;
    }
    if (matchesAny(text, EXPENSE_KEYWORDS)) {
      candidates.push({ ...email, kind: 'expense', signal: 'expense-keyword' });
      continue;
    }
    if (hasAmount && matchesAny(email.from.toLowerCase(), FINANCIAL_SENDER_HINTS)) {
      candidates.push({ ...email, kind: 'expense', signal: 'amount+sender' });
    }
  }
  return candidates;
}

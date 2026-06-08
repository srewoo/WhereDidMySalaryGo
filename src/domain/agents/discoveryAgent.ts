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
];

// Strong income signals only — bare "credited" also appears in refund emails,
// so we require explicit salary/payroll language to avoid false income.
const INCOME_KEYWORDS = ['salary', 'payslip', 'payroll'];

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

    if (matchesAny(text, INCOME_KEYWORDS)) {
      candidates.push({ ...email, kind: 'income', signal: 'income-keyword' });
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

import type { CandidateEmail, ExtractedTransaction } from './types';

/**
 * Agent 2 — Merchant Detection.
 * Turns a candidate email into a structured transaction: merchant, amount,
 * currency, date. Deterministic parsing (sender + amount regex) so it runs
 * without an LLM and is fully testable.
 */

const SYMBOL_TO_CODE: Record<string, string> = {
  '₹': 'INR',
  rs: 'INR',
  'rs.': 'INR',
  inr: 'INR',
  $: 'USD',
  usd: 'USD',
  '€': 'EUR',
  '£': 'GBP',
};

// Matches "₹1,234.50", "Rs. 649", "INR 1200", "$9.99", "€12"
const AMOUNT_RE = /(₹|rs\.?|inr|\$|usd|€|£)\s?([\d,]+(?:\.\d{1,2})?)/gi;

export interface ParsedAmount {
  readonly amount: number;
  readonly currency: string;
}

/** Extracts the most likely charge amount — the largest currency value seen. */
export function extractAmount(text: string): ParsedAmount | null {
  let best: ParsedAmount | null = null;
  for (const match of text.matchAll(AMOUNT_RE)) {
    const symbol = (match[1] ?? '').toLowerCase();
    const raw = (match[2] ?? '').replace(/,/g, '');
    const amount = Number.parseFloat(raw);
    if (!Number.isFinite(amount)) continue;
    const currency = SYMBOL_TO_CODE[symbol] ?? 'INR';
    if (!best || amount > best.amount) best = { amount, currency };
  }
  return best;
}

const GENERIC_LOCALPARTS = new Set([
  'no-reply',
  'noreply',
  'billing',
  'receipts',
  'payments',
  'invoice',
  'orders',
  'support',
  'info',
  'mailer',
  'notifications',
]);

function titleCase(slug: string): string {
  return slug
    .split(/[-_.]/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

/** Derives a merchant name from the sender's display name or email domain. */
export function merchantFromSender(from: string): string {
  const displayMatch = /^\s*"?([^"<]+?)"?\s*</.exec(from);
  const display = displayMatch?.[1]?.trim();
  if (display && !display.includes('@')) return display;

  const emailMatch = /<?([^<>@\s]+)@([^<>\s]+)>?/.exec(from);
  const domain = emailMatch?.[2];
  if (domain) {
    const parts = domain.split('.').filter((p) => p !== 'com' && p !== 'in' && p.length > 1);
    const sld = parts[parts.length - 1] ?? domain;
    return titleCase(sld);
  }
  const local = emailMatch?.[1];
  if (local && !GENERIC_LOCALPARTS.has(local.toLowerCase())) return titleCase(local);
  return 'Unknown';
}

// Promo / refund / reversal language — the amount here is NOT a charge.
const NON_CHARGE_RE = /\b(save|off|discount|cashback|coupon|refund|refunded|reversed|reversal|cancelled|canceled|failed|declined|won)\b/i;

/** Extracts structured transactions from candidate emails (drops unparseable). */
export function extractTransactions(
  candidates: readonly CandidateEmail[],
): ExtractedTransaction[] {
  const out: ExtractedTransaction[] = [];
  for (const c of candidates) {
    const text = `${c.subject} ${c.snippet}`;
    if (NON_CHARGE_RE.test(text)) continue; // promo/refund — not a real charge
    const parsed = extractAmount(text);
    if (!parsed || parsed.amount <= 0) continue;
    out.push({
      emailId: c.id,
      merchant: merchantFromSender(c.from),
      amount: parsed.amount,
      currency: parsed.currency,
      date: c.date,
      kind: c.kind,
    });
  }
  return out;
}

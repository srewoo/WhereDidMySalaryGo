import type { CandidateEmail, EmailKind, ExtractedTransaction } from './types';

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

// A payment/income word must appear right next to the number for it to count
// as a real charge. This rejects cart values, offers, credit limits, reward
// points, etc. — the usual sources of wildly inflated totals.
const MONEY_CONTEXT_RE =
  /(grand total|order total|sub ?total|total|amount|paid|pay\b|charged|debited|credited|payment|receipt|invoice|bill|price|spent|salary|received|deposited|purchase|order\b|transaction|txn)/i;

export interface ParsedAmount {
  readonly amount: number;
  readonly currency: string;
}

/**
 * Extracts the charge amount, but ONLY when a payment/income keyword sits within
 * a short window around the number (e.g. "Total ₹1,234", "₹100000 credited").
 * Amounts with no such context are ignored — this is conservative on purpose:
 * a missed receipt is far better than counting a credit limit as spending.
 */
export function extractAmount(text: string): ParsedAmount | null {
  let best: ParsedAmount | null = null;
  for (const match of text.matchAll(AMOUNT_RE)) {
    const symbol = (match[1] ?? '').toLowerCase();
    const amount = Number.parseFloat((match[2] ?? '').replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const idx = match.index ?? 0;
    const before = text.slice(Math.max(0, idx - 24), idx);
    // Look a little after the number too (for "₹100000 credited"), but stop at a
    // sentence boundary so we don't borrow a keyword from the next clause.
    const after = text.slice(idx + match[0].length, idx + match[0].length + 18).split(/[.;\n]/)[0] ?? '';
    if (!MONEY_CONTEXT_RE.test(`${before} ${after}`)) continue; // no payment context → not a charge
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

// Senders that are banks/cards — for these the email body names the real
// merchant ("debited … at Swiggy"), so we prefer that over the bank name.
const BANK_HINTS = [
  'bank',
  'card',
  'hdfc',
  'icici',
  'sbi',
  'axis',
  'kotak',
  'idfc',
  'rbl',
  'indusind',
  'federal',
  'amex',
  'paytm',
  'phonepe',
  'razorpay',
];

function looksLikeBank(from: string, merchant: string): boolean {
  const hay = `${from} ${merchant}`.toLowerCase();
  return BANK_HINTS.some((h) => hay.includes(h));
}

/** True when a merchant name reads like a bank/card issuer rather than a shop. */
export function isBankMerchant(merchant: string): boolean {
  const key = merchant.toLowerCase();
  return BANK_HINTS.some((h) => key.includes(h));
}

/**
 * True when an email's sender is a bank/card issuer — i.e. this charge is a
 * debit-alert mirror of a real merchant receipt. Used so dedup can drop the
 * alert even after its merchant has been resolved to the real shop name (where
 * `isBankMerchant` on the resolved name would no longer detect it).
 */
export function isBankSender(from: string): boolean {
  return looksLikeBank(from, merchantFromSender(from));
}

// "spent at SWIGGY", "debited … at Amazon", "paid to Uber", "purchase at Croma".
const ALERT_MERCHANT_RE =
  /\b(?:at|to|towards|in favour of)\s+([A-Za-z][A-Za-z0-9&'._ -]{1,28}?)(?=\s+(?:on|for|via|using|ref|txn|dated|of|worth)\b|[.,;:]|\s*$)/i;

/** Pulls the merchant a bank alert mentions in its text, or null if none. */
export function merchantFromAlert(text: string): string | null {
  const m = ALERT_MERCHANT_RE.exec(text);
  const raw = m?.[1]?.trim();
  if (!raw) return null;
  // Reject if it's just a generic word that isn't really a merchant.
  if (/^(your|the|a|an|account|card|us|you)$/i.test(raw)) return null;
  return raw.replace(/\s{2,}/g, ' ');
}

/**
 * Best merchant for a candidate: a bank/card alert names the real merchant in
 * its body, so prefer that; otherwise fall back to the sender-derived name.
 */
export function resolveMerchant(from: string, text: string): string {
  const sender = merchantFromSender(from);
  if (looksLikeBank(from, sender)) {
    const fromAlert = merchantFromAlert(text);
    if (fromAlert) return fromAlert;
  }
  return sender;
}

// Promo / refund / reversal language — the amount here is NOT a charge.
const NON_CHARGE_RE = /\b(save|off|discount|cashback|coupon|refund|refunded|reversed|reversal|cancelled|canceled|failed|declined|won)\b/i;

// Bank / card STATEMENT & balance language — these totals are not single
// purchases (they're statement balances, credit limits, minimum due, etc.).
const STATEMENT_RE =
  /(e-?statement|statement|available balance|available limit|credit limit|minimum (amount )?due|total amount due|amount due|outstanding|account summary|available credit|current balance)/i;

// A single expense above this is almost certainly a statement total / limit
// that slipped through, not a real purchase. Income is never capped.
export const MAX_EXPENSE = 300_000;

/**
 * Promo/statement classification reads only the subject + this many chars of the
 * body. The amount is still extracted from the WHOLE body, but the "is this a
 * real charge?" call must not be vetoed by footer boilerplate ("view your
 * statement", "20% off") buried deep in a long email.
 */
export const GUARD_HEAD_CHARS = 240;

/** The high-signal head used for charge-vs-noise classification. */
export function guardHead(subject: string, snippet: string): string {
  return `${subject} ${snippet.slice(0, GUARD_HEAD_CHARS)}`;
}

/**
 * Charge plausibility guard, shared by the regex extractor and the LLM-enrich
 * path. Rejects promo/refund language, bank statement/limit totals, and
 * implausibly large single expenses. `text` is the email subject + snippet.
 * The LLM is asked to skip these too, but it must not be the only line of
 * defence — a statement balance counted as spend would corrupt every total.
 */
export function passesChargeGuards(text: string, amount: number, kind: EmailKind): boolean {
  return chargeVerdict(text, amount, kind) === 'ok';
}

/**
 * Fine-grained charge classification. Distinguishes a clean charge (`ok`) from
 * an over-cap expense (`oversize-expense`) and from genuine noise (`reject`,
 * i.e. promo/refund/statement). Splitting `oversize-expense` out lets the scan
 * COUNT and surface big-ticket charges the cap excludes, instead of folding
 * them into the same silent drop as promos and statement balances.
 */
export type ChargeVerdict = 'ok' | 'oversize-expense' | 'reject';

export function chargeVerdict(text: string, amount: number, kind: EmailKind): ChargeVerdict {
  if (NON_CHARGE_RE.test(text)) return 'reject'; // promo/refund — not a real charge
  if (STATEMENT_RE.test(text)) return 'reject'; // statement/balance — not a single purchase
  if (amount <= 0) return 'reject';
  if (kind === 'expense' && amount > MAX_EXPENSE) return 'oversize-expense'; // plausible big-ticket, but over the safety cap
  return 'ok';
}

export interface ExtractStats {
  /**
   * Email ids of expense charges that parsed and passed the promo/statement
   * guards but exceeded `MAX_EXPENSE`. Excluded from totals (to keep a stray
   * statement balance from corrupting them) but surfaced so a real large
   * expense isn't silently dropped. Ids (not a bare count) so the LLM-enrich
   * path can union with these without double-counting the same email.
   */
  readonly oversizeExpenseIds: readonly string[];
}

export interface ExtractResult {
  readonly transactions: ExtractedTransaction[];
  readonly stats: ExtractStats;
}

/**
 * Extracts structured transactions from candidate emails (drops unparseable),
 * and reports which charges the over-cap guard excluded so the scan can surface
 * them rather than swallow them silently.
 */
export function extractTransactionsWithStats(
  candidates: readonly CandidateEmail[],
): ExtractResult {
  const out: ExtractedTransaction[] = [];
  const oversizeExpenseIds: string[] = [];
  for (const c of candidates) {
    const text = `${c.subject} ${c.snippet}`;
    const parsed = extractAmount(text); // amount can live anywhere in the body
    if (!parsed) continue;
    // …but classify charge-vs-noise from the head only, so a footer keyword
    // deep in a long email doesn't veto a real receipt/EMI/salary.
    const verdict = chargeVerdict(guardHead(c.subject, c.snippet), parsed.amount, c.kind);
    if (verdict === 'oversize-expense') {
      oversizeExpenseIds.push(c.id);
      continue;
    }
    if (verdict !== 'ok') continue;
    const viaBankAlert = isBankSender(c.from);
    out.push({
      emailId: c.id,
      merchant: resolveMerchant(c.from, text),
      amount: parsed.amount,
      currency: parsed.currency,
      date: c.date,
      kind: c.kind,
      ...(viaBankAlert ? { viaBankAlert: true } : {}),
      description: text,
    });
  }
  return { transactions: out, stats: { oversizeExpenseIds } };
}

/** Extracts structured transactions from candidate emails (drops unparseable). */
export function extractTransactions(
  candidates: readonly CandidateEmail[],
): ExtractedTransaction[] {
  return extractTransactionsWithStats(candidates).transactions;
}

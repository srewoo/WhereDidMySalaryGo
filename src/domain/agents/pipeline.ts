import type { Category, Subscription } from '../types';
import type { CategorySpend } from '../../data/mock';
import { discoverFinancialEmails } from './discoveryAgent';
import { extractTransactions } from './merchantAgent';
import { categorizeTransactions } from './categoryAgent';
import { detectSubscriptions } from './subscriptionAgent';
import { buildMonthlyReport, type MonthlyReport } from './insightAgent';
import type { CategorizedTransaction, ExtractedTransaction, RawEmail } from './types';

const CATEGORY_EMOJI: Record<Category, string> = {
  Food: '🍔',
  Shopping: '🛍️',
  Travel: '✈️',
  Entertainment: '🎬',
  Software: '💻',
  Education: '📚',
  Utilities: '🏠',
  Healthcare: '🩺',
  Transportation: '🚕',
  Housing: '🏘️',
};

export interface ScanResult {
  readonly income: number;
  readonly spend: number;
  readonly subscriptions: Subscription[];
  readonly categories: CategorySpend[];
  readonly transactions: CategorizedTransaction[];
  readonly report: MonthlyReport;
}

function aggregateCategories(txns: readonly CategorizedTransaction[]): CategorySpend[] {
  const sums = new Map<Category, number>();
  for (const t of txns) sums.set(t.category, (sums.get(t.category) ?? 0) + t.amount);
  return [...sums.entries()]
    .map(([category, amount]) => ({
      category,
      emoji: CATEGORY_EMOJI[category],
      amount: Math.round(amount),
      deltaRatio: 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Most frequent currency in the set — totals are computed in this one only. */
function dominantCurrency(items: readonly { currency: string }[]): string {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.currency, (counts.get(i.currency) ?? 0) + 1);
  let best = 'INR';
  let max = 0;
  for (const [cur, n] of counts) if (n > max) [best, max] = [cur, n];
  return best;
}

/**
 * Runs the deterministic agent pipeline (Discovery → Merchant → Category →
 * Subscription → Insight) over raw emails and returns a structured result.
 *
 * Subscription cadence uses the FULL scan window; income/spend/categories are
 * the CURRENT MONTH only (so a 366-day scan doesn't 12× the monthly figures).
 * Totals are computed in a single currency to avoid mixing INR with USD/etc.
 */
export function runScanPipeline(emails: readonly RawEmail[], now: Date): ScanResult {
  const candidates = discoverFinancialEmails(emails);
  return assembleScanResult(extractTransactions(candidates), now);
}

/**
 * Builds the scan result from already-extracted transactions. Split out so an
 * optional LLM enrichment step can contribute extra transactions before the
 * categorise / subscription / aggregate stages run.
 */
export function assembleScanResult(
  extracted: readonly ExtractedTransaction[],
  now: Date,
): ScanResult {
  const dated = extracted.filter((t) => ISO_DATE_RE.test(t.date));

  const currency = dominantCurrency(dated);
  const inCurrency = dated.filter((t) => t.currency === currency);

  // Subscriptions need the whole window to see ≥2 charges.
  const categorizedAll = categorizeTransactions(inCurrency);
  const subscriptions = detectSubscriptions(categorizedAll);
  const subMerchants = new Set(subscriptions.map((s) => s.name.toLowerCase()));

  // Monthly figures: restrict to the month of `now`.
  const monthKey = now.toISOString().slice(0, 7);
  const inMonth = (date: string): boolean => date.startsWith(monthKey);

  const income = Math.round(
    inCurrency
      .filter((t) => t.kind === 'income' && inMonth(t.date))
      .reduce((s, t) => s + t.amount, 0),
  );

  const oneOff = categorizedAll.filter(
    (t) => inMonth(t.date) && !subMerchants.has(t.merchant.toLowerCase()),
  );
  const spend = Math.round(oneOff.reduce((s, t) => s + t.amount, 0));
  const categories = aggregateCategories(oneOff);

  const report = buildMonthlyReport({ income, spend, subscriptions, categories }, now);

  return { income, spend, subscriptions, categories, transactions: categorizedAll, report };
}

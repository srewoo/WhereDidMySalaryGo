import type { Category, Subscription } from '../types';
import type { CategorySpend } from '../../data/mock';
import { discoverFinancialEmails } from './discoveryAgent';
import { extractTransactionsWithStats, isBankMerchant } from './merchantAgent';
import { categorizeTransactions } from './categoryAgent';
import { detectSubscriptions } from './subscriptionAgent';
import { buildMonthlyReport, type MonthlyReport } from './insightAgent';
import type { CategorizedTransaction, ExtractedTransaction, RawEmail } from './types';

const CATEGORY_EMOJI: Record<Category, string> = {
  Food: '🍔',
  Shopping: '🛍️',
  Electronics: '📱',
  Travel: '✈️',
  'Utility Bills': '🧾',
  EMIs: '🏦',
  Rent: '🏠',
  Insurance: '🛡️',
  Healthcare: '🏥',
  Education: '🎓',
  Entertainment: '🎬',
  Other: '📦',
};

/** Per-currency spend/income for a reporting period (no FX conversion). */
export interface CurrencyTotals {
  readonly currency: string;
  readonly spend: number;
  readonly income: number;
  readonly count: number;
}

export interface ScanResult {
  readonly income: number;
  /** One-off spend for the report month (recurring subscription charges excluded). */
  readonly spend: number;
  /** Subscription charges for the report month — same basis as `spend`. */
  readonly subscriptionsSpend: number;
  readonly subscriptions: Subscription[];
  readonly categories: CategorySpend[];
  readonly transactions: CategorizedTransaction[];
  readonly report: MonthlyReport;
  /** Currency all the totals above are reported in (the dominant one seen). */
  readonly currency: string;
  /** Count of transactions in OTHER currencies, excluded from the totals. */
  readonly excludedCurrencyCount: number;
  /**
   * The calendar month (YYYY-MM) the headline figures cover. Not necessarily
   * `now`'s month: if the current month has no salary yet (an early-in-the-month
   * scan), we fall back to the latest month that does, so the savings rate isn't
   * computed against a near-zero partial month.
   */
  readonly reportMonth: string;
  /** True when the report month actually contains income — savings rate is meaningful only then. */
  readonly hasIncome: boolean;
  /**
   * Expense charges excluded from totals for exceeding the single-charge safety
   * cap (likely big-ticket purchases). Surfaced, not silently dropped.
   */
  readonly excludedLargeExpenseCount: number;
  /**
   * Spend/income per currency for the report month, including the dominant one.
   * Lets the UI show "+ $120 in USD" instead of silently omitting non-dominant
   * currencies from an INR-only headline.
   */
  readonly currencyBreakdown: CurrencyTotals[];
}

/** Optional stats the caller (deterministic or LLM path) feeds into the result. */
export interface AssembleOptions {
  /** Email ids of expense charges excluded for exceeding the over-cap guard. */
  readonly oversizeExpenseIds?: readonly string[];
}

/**
 * Collapses the same transaction seen in more than one email — e.g. a merchant
 * receipt AND the bank's debit alert for the same purchase. Keyed by
 * kind+currency+rounded-amount+date.
 *
 * Within a collision group, a bank/card debit alert is treated as a MIRROR of a
 * real merchant receipt: when both are present we keep every non-bank receipt
 * and drop the bank alerts. Crucially, two genuinely distinct same-day,
 * same-amount NON-bank charges (e.g. two identical coffees) are BOTH kept — only
 * the receipt-vs-alert duplication is collapsed, never two real purchases.
 */
export function dedupeTransactions(
  txns: readonly ExtractedTransaction[],
): ExtractedTransaction[] {
  const groups = new Map<string, ExtractedTransaction[]>();
  for (const t of txns) {
    const key = `${t.kind}|${t.currency}|${Math.round(t.amount)}|${t.date}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  // A charge is a bank-alert mirror if it came from a bank sender (flag) OR its
  // merchant still reads like a bank (e.g. an unresolved alert). Both must count
  // so the synthetic dedup unit tests (merchant-only) and real scans agree.
  const isMirror = (t: ExtractedTransaction): boolean =>
    t.viaBankAlert === true || isBankMerchant(t.merchant);

  const out: ExtractedTransaction[] = [];
  for (const list of groups.values()) {
    const receipts = list.filter((t) => !isMirror(t));
    // Keep every distinct merchant receipt; their bank-alert mirrors are dropped.
    // If the group is bank-alerts only (no receipt to mirror), keep those as-is.
    out.push(...(receipts.length > 0 ? receipts : list));
  }
  return out;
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

const MONTH_RE = /^\d{4}-\d{2}/;

/** Month key (YYYY-MM) of an ISO date. */
function monthOf(date: string): string {
  return date.slice(0, 7);
}

/**
 * Chooses the calendar month the headline figures should cover. Prefers `now`'s
 * month, but only if it actually has income — otherwise an early-in-the-month
 * scan (salary not credited yet) would compute a savings rate against a
 * near-empty month. Falls back to the latest month that has income, then the
 * latest with any expense, then `now`'s month.
 */
export function chooseReportMonth(
  txns: readonly { kind: ExtractedTransaction['kind']; date: string }[],
  now: Date,
): { reportMonth: string; hasIncome: boolean } {
  const currentMonth = now.toISOString().slice(0, 7);
  const incomeMonths = txns.filter((t) => t.kind === 'income').map((t) => monthOf(t.date));
  if (incomeMonths.includes(currentMonth)) return { reportMonth: currentMonth, hasIncome: true };

  const latest = (months: string[]): string | undefined => [...months].sort().pop();
  const latestIncome = latest(incomeMonths);
  if (latestIncome) return { reportMonth: latestIncome, hasIncome: true };

  const latestExpense = latest(txns.filter((t) => t.kind === 'expense').map((t) => monthOf(t.date)));
  return { reportMonth: latestExpense ?? currentMonth, hasIncome: false };
}

/**
 * Runs the deterministic agent pipeline (Discovery → Merchant → Category →
 * Subscription → Insight) over raw emails and returns a structured result.
 *
 * Subscription cadence uses the FULL scan window; income, spend, subscription
 * spend and categories cover a SINGLE report month (so a 366-day scan doesn't
 * 12× the monthly figures) — all on the same calendar-month, actual-cash basis.
 * Totals are computed in a single currency; other currencies are surfaced, not
 * silently mixed (we don't invent FX rates).
 */
export function runScanPipeline(emails: readonly RawEmail[], now: Date): ScanResult {
  const candidates = discoverFinancialEmails(emails);
  const { transactions, stats } = extractTransactionsWithStats(candidates);
  return assembleScanResult(transactions, now, { oversizeExpenseIds: stats.oversizeExpenseIds });
}

/**
 * Builds the scan result from already-extracted transactions. Split out so an
 * optional LLM enrichment step can contribute extra transactions before the
 * categorise / subscription / aggregate stages run.
 */
export function assembleScanResult(
  extracted: readonly ExtractedTransaction[],
  now: Date,
  opts: AssembleOptions = {},
): ScanResult {
  const dated = dedupeTransactions(extracted.filter((t) => MONTH_RE.test(t.date) && ISO_DATE_RE.test(t.date)));

  const currency = dominantCurrency(dated);
  const inCurrency = dated.filter((t) => t.currency === currency);
  // Surface (don't silently swallow) transactions in other currencies — totals
  // are single-currency for now since we don't invent FX rates.
  const excludedCurrencyCount = dated.length - inCurrency.length;

  // Subscriptions need the whole window to see ≥2 charges.
  const categorizedAll = categorizeTransactions(inCurrency);
  const subscriptions = detectSubscriptions(categorizedAll);
  const subMerchants = new Set(subscriptions.map((s) => s.name.toLowerCase()));

  // Pick the report month from the dominant-currency cash so the savings rate is
  // computed over a month that actually has a salary credit (see chooseReportMonth).
  const { reportMonth, hasIncome } = chooseReportMonth(inCurrency, now);
  const inMonth = (date: string): boolean => monthOf(date) === reportMonth;

  const income = Math.round(
    inCurrency
      .filter((t) => t.kind === 'income' && inMonth(t.date))
      .reduce((s, t) => s + t.amount, 0),
  );

  // Split the report month's expense charges into one-off vs subscription. Both
  // are actual cash in that month, so they share a basis and sum to total spend.
  const monthExpenses = categorizedAll.filter((t) => inMonth(t.date));
  const oneOff = monthExpenses.filter((t) => !subMerchants.has(t.merchant.toLowerCase()));
  const subThisMonth = monthExpenses.filter((t) => subMerchants.has(t.merchant.toLowerCase()));

  const spend = Math.round(oneOff.reduce((s, t) => s + t.amount, 0));
  const subscriptionsSpend = Math.round(subThisMonth.reduce((s, t) => s + t.amount, 0));
  // "Where did my salary go" by category covers ALL spend this month, including
  // subscriptions — otherwise a big recurring bucket silently vanishes.
  const categories = aggregateCategories(monthExpenses);

  // Per-currency totals for the report month across ALL currencies (incl. the
  // dominant one), so the UI can show what the single-currency headline omits.
  const currencyBreakdown = buildCurrencyBreakdown(dated.filter((t) => inMonth(t.date)));

  const report = buildMonthlyReport(
    { income, spend, subscriptionsSpend, subscriptions, categories, hasIncome },
    now,
  );

  return {
    income,
    spend,
    subscriptionsSpend,
    subscriptions,
    categories,
    transactions: categorizedAll,
    report,
    currency,
    excludedCurrencyCount,
    reportMonth,
    hasIncome,
    excludedLargeExpenseCount: opts.oversizeExpenseIds?.length ?? 0,
    currencyBreakdown,
  };
}

/** Sums spend/income per currency (no FX), sorted by overall magnitude. */
function buildCurrencyBreakdown(txns: readonly ExtractedTransaction[]): CurrencyTotals[] {
  const byCur = new Map<string, { spend: number; income: number; count: number }>();
  for (const t of txns) {
    const e = byCur.get(t.currency) ?? { spend: 0, income: 0, count: 0 };
    if (t.kind === 'income') e.income += t.amount;
    else e.spend += t.amount;
    e.count += 1;
    byCur.set(t.currency, e);
  }
  return [...byCur.entries()]
    .map(([currency, e]) => ({
      currency,
      spend: Math.round(e.spend),
      income: Math.round(e.income),
      count: e.count,
    }))
    .sort((a, b) => b.spend + b.income - (a.spend + a.income));
}

import type { BillingFrequency, Category, Subscription } from '../types';
import type { CategorizedTransaction } from './types';

/**
 * Agent 3 — Subscription Detection.
 * Groups transactions by merchant and infers a recurring cadence (monthly /
 * quarterly / yearly) from the spacing between charges.
 */

const MS_PER_DAY = 86_400_000;

/** Merchants we treat as subscriptions even from a single observed charge. */
const KNOWN_SUBSCRIPTIONS = new Set([
  'netflix',
  'spotify',
  'chatgpt',
  'canva',
  'audible',
  'google one',
  'dropbox',
  'onedrive',
  'youtube',
  'icloud',
  'adobe',
  'notion',
]);

const SERVICE_GROUPS: ReadonlyArray<[readonly string[], string]> = [
  [['google one', 'dropbox', 'onedrive', 'icloud'], 'cloud-storage'],
];

/** Categories where a recurring cadence is plausible from just two charges. */
const RECURRING_CATEGORIES = new Set<Category>(['Utility Bills', 'EMIs', 'Electronics']);

function daysBetween(a: string, b: string): number {
  return Math.abs(new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / MS_PER_DAY;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2 : (sorted[mid] ?? 0);
}

/** Maps a median inter-charge interval (days) to a billing frequency. */
export function classifyFrequency(intervalDays: number): BillingFrequency | null {
  if (intervalDays >= 24 && intervalDays <= 38) return 'monthly';
  if (intervalDays >= 80 && intervalDays <= 100) return 'quarterly';
  if (intervalDays >= 330 && intervalDays <= 400) return 'yearly';
  return null;
}

function serviceGroupFor(merchant: string): string | undefined {
  const key = merchant.toLowerCase();
  for (const [needles, group] of SERVICE_GROUPS) {
    if (needles.some((n) => key.includes(n))) return group;
  }
  return undefined;
}

function commonCategory(txns: CategorizedTransaction[]): Category {
  const counts = new Map<Category, number>();
  for (const t of txns) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  let best: Category = txns[0]?.category ?? 'Shopping';
  let max = 0;
  for (const [cat, n] of counts) if (n > max) [best, max] = [cat, n];
  return best;
}

export function detectSubscriptions(txns: readonly CategorizedTransaction[]): Subscription[] {
  const groups = new Map<string, CategorizedTransaction[]>();
  for (const t of txns) {
    const key = t.merchant.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }

  const subs: Subscription[] = [];
  for (const [key, list] of groups) {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      intervals.push(daysBetween(sorted[i - 1]!.date, sorted[i]!.date));
    }
    const category = commonCategory(sorted);
    const known = KNOWN_SUBSCRIPTIONS.has(key);

    let frequency = classifyFrequency(median(intervals));
    // Cadence is "measured" only when derived from real spacing between ≥2
    // charges. A single-charge known service gets an *assumed* monthly cadence
    // below — flagged so downstream savings logic doesn't annualise one charge
    // × 12 (a yearly Netflix/Adobe plan seen once would otherwise read as 12×).
    let cadenceConfidence: 'measured' | 'assumed' = 'measured';
    // Two charges in a high-churn category (Shopping/Food/etc.) are almost
    // certainly two separate purchases, not a subscription. Require ≥3 charges,
    // a recurring-friendly category, or a known service.
    if (frequency && sorted.length < 3 && !known && !RECURRING_CATEGORIES.has(category)) {
      frequency = null;
    }
    if (!frequency && known) frequency = 'monthly';
    if (!frequency) continue; // not recurring → not a subscription
    // No real interval observed (single charge) ⇒ the cadence is a guess.
    if (intervals.length === 0) cadenceConfidence = 'assumed';

    const latest = sorted[sorted.length - 1]!;
    // Keep a price point whenever the amount changes (captures price hikes,
    // tolerates multiple same-day charges keyed by id rather than date).
    const priceHistory: { date: string; amount: number }[] = [];
    for (const t of sorted) {
      if (priceHistory[priceHistory.length - 1]?.amount !== t.amount) {
        priceHistory.push({ date: t.date, amount: t.amount });
      }
    }
    const group = serviceGroupFor(latest.merchant);

    subs.push({
      id: key.replace(/\s+/g, '-'),
      name: latest.merchant,
      category,
      amount: latest.amount,
      currency: latest.currency,
      frequency,
      cadenceConfidence,
      lastSeen: latest.date,
      priceHistory,
      ...(group ? { serviceGroup: group } : {}),
    });
  }
  return subs.sort((a, b) => b.amount - a.amount);
}

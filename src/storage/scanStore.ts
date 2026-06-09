import { z } from 'zod';
import { subscriptionSchema } from '../domain/types';
import { defaultStore, type KeyValueStore } from './settings';
import type { AppData } from '../data/appData';

const categorySpendSchema = z.object({
  category: z.string(),
  emoji: z.string(),
  amount: z.number(),
  deltaRatio: z.number(),
});

const currencyTotalsSchema = z.object({
  currency: z.string(),
  spend: z.number(),
  income: z.number(),
  count: z.number(),
});

export const storedScanSchema = z.object({
  income: z.number(),
  spend: z.number(),
  // Defaults keep scans written before these fields were added loadable.
  subscriptionsSpend: z.number().default(0),
  currency: z.string().default('INR'),
  excludedCurrencyCount: z.number().default(0),
  reportMonth: z.string().default(''),
  hasIncome: z.boolean().default(true),
  excludedLargeExpenseCount: z.number().default(0),
  currencyBreakdown: z.array(currencyTotalsSchema).default([]),
  subscriptions: z.array(subscriptionSchema),
  categories: z.array(categorySpendSchema),
  scannedAt: z.string(),
  truncated: z.boolean().default(false),
});

export type StoredScan = z.infer<typeof storedScanSchema>;

const STORAGE_KEY = 'wdmsg:scan';

export async function loadScan(store: KeyValueStore = defaultStore()): Promise<StoredScan | null> {
  const raw = await store.get(STORAGE_KEY);
  const parsed = storedScanSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Save input — fields with schema defaults are optional. */
export type ScanToSave = Omit<
  StoredScan,
  | 'scannedAt'
  | 'truncated'
  | 'subscriptionsSpend'
  | 'currency'
  | 'excludedCurrencyCount'
  | 'reportMonth'
  | 'hasIncome'
  | 'excludedLargeExpenseCount'
  | 'currencyBreakdown'
> & {
  truncated?: boolean;
  subscriptionsSpend?: number;
  currency?: string;
  excludedCurrencyCount?: number;
  reportMonth?: string;
  hasIncome?: boolean;
  excludedLargeExpenseCount?: number;
  currencyBreakdown?: StoredScan['currencyBreakdown'];
};

export async function saveScan(
  scan: ScanToSave,
  scannedAtISO: string,
  store: KeyValueStore = defaultStore(),
): Promise<StoredScan> {
  const next = storedScanSchema.parse({ ...scan, scannedAt: scannedAtISO });
  await store.set(STORAGE_KEY, next);
  return next;
}

export async function clearScan(store: KeyValueStore = defaultStore()): Promise<void> {
  await store.set(STORAGE_KEY, null);
}

/** Adapts a persisted scan to the AppData shape the screens render. */
export function scanToAppData(scan: StoredScan): AppData {
  return {
    income: scan.income,
    spend: scan.spend,
    subscriptionsSpend: scan.subscriptionsSpend,
    currency: scan.currency,
    excludedCurrencyCount: scan.excludedCurrencyCount,
    reportMonth: scan.reportMonth,
    hasIncome: scan.hasIncome,
    excludedLargeExpenseCount: scan.excludedLargeExpenseCount,
    currencyBreakdown: scan.currencyBreakdown,
    subscriptions: scan.subscriptions,
    categories: scan.categories,
  };
}

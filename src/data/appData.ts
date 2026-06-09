import type { Subscription } from '../domain/types';
import type { CurrencyTotals } from '../domain/agents/pipeline';
import {
  DEMO_SUBSCRIPTIONS_SPEND,
  MOCK_CATEGORY_SPEND,
  MOCK_SUBSCRIPTIONS,
  MONTHLY_INCOME,
  MONTHLY_SPEND,
  type CategorySpend,
} from './mock';

/** The financial data a populated UI renders. Empty until a real scan exists. */
export interface AppData {
  readonly income: number;
  /** One-off spend this month (subscriptions tracked separately). */
  readonly spend: number;
  /** Subscription spend this month (same basis as `spend`). */
  readonly subscriptionsSpend: number;
  /** Currency the figures are in. */
  readonly currency: string;
  /** Transactions in other currencies, excluded from the totals. */
  readonly excludedCurrencyCount: number;
  /** Calendar month (YYYY-MM) the figures cover; '' when not from a real scan. */
  readonly reportMonth: string;
  /** Whether the report month has income — the savings rate is shown only if true. */
  readonly hasIncome: boolean;
  /** Big-ticket expense charges excluded by the safety cap (surfaced, not dropped). */
  readonly excludedLargeExpenseCount: number;
  /** Per-currency spend/income for the report month (so non-dominant ones are visible). */
  readonly currencyBreakdown: CurrencyTotals[];
  readonly subscriptions: Subscription[];
  readonly categories: CategorySpend[];
}

/** Sample dataset — shown only when the user opts into demo mode. */
export const DEMO_DATA: AppData = {
  income: MONTHLY_INCOME,
  spend: MONTHLY_SPEND,
  subscriptionsSpend: DEMO_SUBSCRIPTIONS_SPEND,
  currency: 'INR',
  excludedCurrencyCount: 0,
  reportMonth: '',
  hasIncome: true,
  excludedLargeExpenseCount: 0,
  currencyBreakdown: [],
  subscriptions: MOCK_SUBSCRIPTIONS,
  categories: MOCK_CATEGORY_SPEND,
};

/** What a freshly-connected inbox shows until the backend scan returns results. */
export const EMPTY_DATA: AppData = {
  income: 0,
  spend: 0,
  subscriptionsSpend: 0,
  currency: 'INR',
  excludedCurrencyCount: 0,
  reportMonth: '',
  hasIncome: false,
  excludedLargeExpenseCount: 0,
  currencyBreakdown: [],
  subscriptions: [],
  categories: [],
};

export function hasFinancialData(data: AppData): boolean {
  return data.subscriptions.length > 0 || data.spend > 0 || data.categories.length > 0;
}

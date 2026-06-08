import type { Subscription } from '../domain/types';
import {
  MOCK_CATEGORY_SPEND,
  MOCK_SUBSCRIPTIONS,
  MONTHLY_INCOME,
  MONTHLY_SPEND,
  type CategorySpend,
} from './mock';

/** The financial data a populated UI renders. Empty until a real scan exists. */
export interface AppData {
  readonly income: number;
  readonly spend: number;
  readonly subscriptions: Subscription[];
  readonly categories: CategorySpend[];
}

/** Sample dataset — shown only when the user opts into demo mode. */
export const DEMO_DATA: AppData = {
  income: MONTHLY_INCOME,
  spend: MONTHLY_SPEND,
  subscriptions: MOCK_SUBSCRIPTIONS,
  categories: MOCK_CATEGORY_SPEND,
};

/** What a freshly-connected inbox shows until the backend scan returns results. */
export const EMPTY_DATA: AppData = {
  income: 0,
  spend: 0,
  subscriptions: [],
  categories: [],
};

export function hasFinancialData(data: AppData): boolean {
  return data.subscriptions.length > 0 || data.spend > 0 || data.categories.length > 0;
}

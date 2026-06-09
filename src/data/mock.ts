import type { Subscription } from '../domain/types';
import { totalMonthlyCost } from '../domain/money/subscriptions';

/** "Today" anchor for the demo so leak detection is deterministic. */
export const DEMO_NOW = new Date('2026-06-08T12:00:00Z');

export const MONTHLY_INCOME = 100000;
/** One-off spend only — subscriptions are tracked in `DEMO_SUBSCRIPTIONS_SPEND`. */
export const MONTHLY_SPEND = 66500;

/** Sample subscriptions drawn from the PRD examples. */
export const MOCK_SUBSCRIPTIONS: Subscription[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'Shopping',
    amount: 649,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-06-01',
    priceHistory: [
      { date: '2025-08-01', amount: 599 },
      { date: '2026-02-01', amount: 649 },
    ],
  },
  {
    id: 'spotify',
    name: 'Spotify',
    category: 'Shopping',
    amount: 119,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-06-02',
    priceHistory: [],
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT Plus',
    category: 'Electronics',
    amount: 1699,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-06-05',
    priceHistory: [],
  },
  {
    id: 'canva',
    name: 'Canva Pro',
    category: 'Electronics',
    amount: 699,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-06-03',
    priceHistory: [
      { date: '2026-01-01', amount: 499 },
      { date: '2026-06-01', amount: 699 },
    ],
  },
  {
    id: 'audible',
    name: 'Audible',
    category: 'Shopping',
    amount: 199,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-02-01',
    priceHistory: [],
  },
  {
    id: 'gone',
    name: 'Google One',
    category: 'Electronics',
    amount: 130,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-05-20',
    serviceGroup: 'cloud-storage',
    priceHistory: [],
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    category: 'Electronics',
    amount: 1200,
    currency: 'INR',
    frequency: 'yearly',
    lastSeen: '2026-04-11',
    serviceGroup: 'cloud-storage',
    priceHistory: [],
  },
  {
    id: 'onedrive',
    name: 'OneDrive',
    category: 'Electronics',
    amount: 200,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-05-30',
    serviceGroup: 'cloud-storage',
    priceHistory: [],
  },
];

export interface CategorySpend {
  readonly category: string;
  readonly emoji: string;
  readonly amount: number;
  readonly deltaRatio: number;
}

/**
 * Average monthly subscription spend in the sample data. Computed from the
 * mock subscriptions so the demo dashboard's "Subs" figure matches the
 * Subscriptions tab's "/month" total exactly.
 */
export const DEMO_SUBSCRIPTIONS_SPEND = Math.round(totalMonthlyCost(MOCK_SUBSCRIPTIONS));

/**
 * Category breakdown INCLUDES subscription spend (Shopping carries Netflix /
 * Spotify / Audible; Electronics carries ChatGPT / Canva / cloud storage), so
 * the "where did my salary go" view accounts for every rupee. One-off portion
 * (`MONTHLY_SPEND`) + subscription portion (`DEMO_SUBSCRIPTIONS_SPEND`) equals
 * the category total.
 */
export const MOCK_CATEGORY_SPEND: CategorySpend[] = [
  { category: 'Food', emoji: '🍔', amount: 18400, deltaRatio: 0.34 },
  { category: 'EMIs', emoji: '🏦', amount: 15000, deltaRatio: 0 },
  { category: 'Shopping', emoji: '🛍️', amount: 14567, deltaRatio: -0.08 },
  { category: 'Electronics', emoji: '📱', amount: 11728, deltaRatio: 0.05 },
  { category: 'Travel', emoji: '✈️', amount: 6100, deltaRatio: 0.12 },
  { category: 'Utility Bills', emoji: '🧾', amount: 4500, deltaRatio: 0.02 },
];

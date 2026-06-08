import type { Subscription } from '../domain/types';

/** "Today" anchor for the demo so leak detection is deterministic. */
export const DEMO_NOW = new Date('2026-06-08T12:00:00Z');

export const MONTHLY_INCOME = 100000;
export const MONTHLY_SPEND = 72000;

/** Sample subscriptions drawn from the PRD examples. */
export const MOCK_SUBSCRIPTIONS: Subscription[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'Entertainment',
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
    category: 'Entertainment',
    amount: 119,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-06-02',
    priceHistory: [],
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT Plus',
    category: 'Software',
    amount: 1699,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-06-05',
    priceHistory: [],
  },
  {
    id: 'canva',
    name: 'Canva Pro',
    category: 'Software',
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
    category: 'Entertainment',
    amount: 199,
    currency: 'INR',
    frequency: 'monthly',
    lastSeen: '2026-02-01',
    priceHistory: [],
  },
  {
    id: 'gone',
    name: 'Google One',
    category: 'Software',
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
    category: 'Software',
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
    category: 'Software',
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

export const MOCK_CATEGORY_SPEND: CategorySpend[] = [
  { category: 'Food', emoji: '🍔', amount: 18400, deltaRatio: 0.34 },
  { category: 'Shopping', emoji: '🛍️', amount: 13600, deltaRatio: -0.08 },
  { category: 'Entertainment', emoji: '🎬', amount: 8900, deltaRatio: 0 },
  { category: 'Software', emoji: '💻', amount: 6300, deltaRatio: 0.05 },
  { category: 'Travel', emoji: '✈️', amount: 6100, deltaRatio: 0.12 },
  { category: 'Transportation', emoji: '🚕', amount: 4200, deltaRatio: -0.03 },
  { category: 'Utilities', emoji: '🏠', amount: 14500, deltaRatio: 0.02 },
];

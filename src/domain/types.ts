import { z } from 'zod';

/** The ten spend categories defined in the PRD (Feature 4). */
export const CATEGORIES = [
  'Food',
  'Shopping',
  'Travel',
  'Entertainment',
  'Software',
  'Education',
  'Utilities',
  'Healthcare',
  'Transportation',
  'Housing',
] as const;

export const categorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof categorySchema>;

export const billingFrequencySchema = z.enum(['monthly', 'quarterly', 'yearly']);
export type BillingFrequency = z.infer<typeof billingFrequencySchema>;

/** A single observed price point, used for price-increase detection (Feature 7). */
export const pricePointSchema = z.object({
  /** ISO-8601 date (YYYY-MM-DD). */
  date: z.string().date(),
  amount: z.number().nonnegative(),
});
export type PricePoint = z.infer<typeof pricePointSchema>;

export const subscriptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: categorySchema,
  amount: z.number().nonnegative(),
  currency: z.string().length(3).default('INR'),
  frequency: billingFrequencySchema,
  /** ISO date of the most recent receipt/activity email for this service. */
  lastSeen: z.string().date(),
  /** Optional tag grouping interchangeable services (e.g. "cloud-storage"). */
  serviceGroup: z.string().optional(),
  priceHistory: z.array(pricePointSchema).default([]),
});
export type Subscription = z.infer<typeof subscriptionSchema>;

export const transactionSchema = z.object({
  id: z.string().min(1),
  merchant: z.string().min(1),
  category: categorySchema,
  amount: z.number().nonnegative(),
  currency: z.string().length(3).default('INR'),
  date: z.string().date(),
});
export type Transaction = z.infer<typeof transactionSchema>;

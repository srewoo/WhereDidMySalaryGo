import { z } from 'zod';

/**
 * Spend categories surfaced in the dashboard. Beyond the original retail-centric
 * six, real inboxes carry rent, insurance, healthcare, education and
 * entertainment — folding those into "Shopping" both inflated that bucket and
 * mislabelled the "biggest category" insight. `Other` is the explicit catch-all
 * (so an unknown merchant is visibly unclassified, not silently "Shopping").
 */
export const CATEGORIES = [
  'Food',
  'Shopping',
  'Electronics',
  'Travel',
  'Utility Bills',
  'EMIs',
  'Rent',
  'Insurance',
  'Healthcare',
  'Education',
  'Entertainment',
  'Other',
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
  /**
   * How the billing cadence was established. `measured` = inferred from ≥2 real
   * charges. `assumed` = only one charge seen for a known service, so the
   * monthly cadence is a guess. Assumed-cadence subs are listed but excluded
   * from savings/leak figures (annualising one charge × 12 can overstate a
   * yearly plan's cost by 12×). Absent ⇒ treated as `measured` (back-compat).
   */
  cadenceConfidence: z.enum(['measured', 'assumed']).optional(),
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

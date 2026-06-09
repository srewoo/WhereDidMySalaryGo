import { describe, expect, it } from 'vitest';
import { dedupeTransactions, runScanPipeline } from './pipeline';
import type { ExtractedTransaction, RawEmail } from './types';

const NOW = new Date('2026-06-08T12:00:00Z');

/** A realistic inbox slice spanning two months. */
const INBOX: RawEmail[] = [
  { id: '1', from: 'Netflix <info@netflix.com>', subject: 'Your Netflix receipt', snippet: 'You paid ₹649', date: '2026-05-03' },
  { id: '2', from: 'Netflix <info@netflix.com>', subject: 'Your Netflix receipt', snippet: 'You paid ₹649', date: '2026-06-03' },
  { id: '3', from: 'billing@swiggy.in', subject: 'Order delivered', snippet: 'Total ₹480 paid', date: '2026-06-05' },
  { id: '4', from: 'Amazon <auto-confirm@amazon.in>', subject: 'Your order invoice', snippet: 'Order total ₹2,300', date: '2026-06-06' },
  { id: '5', from: 'payroll@acme.com', subject: 'Salary credited', snippet: 'INR 100000 credited to your account', date: '2026-06-01' },
  { id: '6', from: 'news@blog.com', subject: 'Weekly newsletter', snippet: 'Top stories this week', date: '2026-06-02' },
];

describe('runScanPipeline (end-to-end agents 1→6)', () => {
  const result = runScanPipeline(INBOX, NOW);

  it('should detect the recurring Netflix subscription', () => {
    const netflix = result.subscriptions.find((s) => s.name === 'Netflix');
    expect(netflix).toBeDefined();
    expect(netflix!.frequency).toBe('monthly');
    expect(netflix!.amount).toBe(649);
  });

  it('should detect income from the salary email', () => {
    expect(result.income).toBe(100000);
  });

  it('should record one-off spend excluding subscriptions', () => {
    // Swiggy 480 + Amazon 2300; Netflix is a subscription, not counted in spend
    expect(result.spend).toBe(2780);
  });

  it('should aggregate categories including subscription spend', () => {
    const cats = result.categories.map((c) => c.category);
    expect(cats).toContain('Food');
    expect(cats).toContain('Shopping');
    // Amazon (one-off) lands in Shopping; the recurring Netflix charge now lands
    // in Entertainment (not folded into Shopping) — but it is STILL counted in
    // the breakdown, not dropped.
    expect(cats).toContain('Entertainment');
    const shopping = result.categories.find((c) => c.category === 'Shopping');
    expect(shopping?.amount).toBe(2300); // Amazon only
    const entertainment = result.categories.find((c) => c.category === 'Entertainment');
    expect(entertainment?.amount).toBe(649); // June Netflix charge
  });

  it('should report current-month subscription spend on the same basis as spend', () => {
    // Only the June Netflix charge (₹649) falls in the current month; the May one
    // does not. spend (one-off) + subscriptionsSpend = this month's total outflow.
    expect(result.subscriptionsSpend).toBe(649);
    const categoryTotal = result.categories.reduce((s, c) => s + c.amount, 0);
    expect(result.spend + result.subscriptionsSpend).toBe(categoryTotal);
  });

  it('should ignore the newsletter entirely', () => {
    expect(result.transactions.some((t) => t.merchant.toLowerCase().includes('blog'))).toBe(false);
  });

  it('should produce a coherent monthly report', () => {
    expect(result.report.income).toBe(100000);
    expect(result.report.savingsRatePct).toBeGreaterThan(0);
    expect(result.report.leakScore).toBeGreaterThanOrEqual(0);
  });
});

describe('runScanPipeline — monthly figures over a multi-month window', () => {
  const MULTI: RawEmail[] = [
    { id: 's5', from: 'payroll@acme.com', subject: 'Salary credited', snippet: 'INR 100000 credited', date: '2026-05-01' },
    { id: 's6', from: 'payroll@acme.com', subject: 'Salary credited', snippet: 'INR 100000 credited', date: '2026-06-01' },
    { id: 'a5', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹1,000', date: '2026-05-06' },
    { id: 'a6', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹2,300', date: '2026-06-06' },
  ];
  const result = runScanPipeline(MULTI, NOW);

  it('should count income for the current month only (not 12× the window)', () => {
    expect(result.income).toBe(100000);
  });

  it('should count spend for the current month only', () => {
    expect(result.spend).toBe(2300); // June Amazon only; May excluded
  });

  it('should not classify two monthly Amazon orders as a subscription', () => {
    expect(result.subscriptions.some((s) => s.name === 'Amazon')).toBe(false);
  });
});

describe('runScanPipeline — subscription not billed in the current month', () => {
  const INBOX: RawEmail[] = [
    // Netflix billed in April + May (→ monthly subscription), but NOT in June.
    { id: 'n4', from: 'Netflix <info@netflix.com>', subject: 'Receipt', snippet: 'You paid ₹649', date: '2026-04-03' },
    { id: 'n5', from: 'Netflix <info@netflix.com>', subject: 'Receipt', snippet: 'You paid ₹649', date: '2026-05-03' },
    // A one-off Amazon order in June.
    { id: 'a6', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹2,300', date: '2026-06-06' },
  ];
  const result = runScanPipeline(INBOX, NOW);

  it('should still detect the subscription from the full window', () => {
    expect(result.subscriptions.some((s) => s.name === 'Netflix')).toBe(true);
  });

  it('should count zero subscription spend this month (no June charge)', () => {
    expect(result.subscriptionsSpend).toBe(0);
    expect(result.spend).toBe(2300); // only the one-off Amazon order
  });
});

describe('runScanPipeline — income from a bank credit alert (no "salary" word)', () => {
  const INBOX: RawEmail[] = [
    { id: 'cr', from: 'alerts@hdfcbank.net', subject: 'Transaction alert', snippet: 'Your account has been credited with INR 100000', date: '2026-06-01' },
    { id: 'dr', from: 'alerts@hdfcbank.net', subject: 'Transaction alert', snippet: 'INR 2,300 debited at Amazon', date: '2026-06-06' },
  ];
  const result = runScanPipeline(INBOX, NOW);

  it('should count the credit alert as income', () => {
    expect(result.income).toBe(100000);
  });

  it('should count the debit alert as spend', () => {
    expect(result.spend).toBe(2300);
  });
});

describe('dedupeTransactions', () => {
  const tx = (over: Partial<ExtractedTransaction>): ExtractedTransaction => ({
    emailId: 'e',
    merchant: 'Amazon',
    amount: 2300,
    currency: 'INR',
    date: '2026-06-06',
    kind: 'expense',
    ...over,
  });

  it('should collapse a receipt and its bank alert, keeping the real merchant', () => {
    const out = dedupeTransactions([
      tx({ emailId: 'receipt', merchant: 'Amazon' }),
      tx({ emailId: 'alert', merchant: 'Hdfcbank' }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.merchant).toBe('Amazon'); // non-bank merchant wins
  });

  it('should keep distinct amounts/dates separate', () => {
    const out = dedupeTransactions([
      tx({ emailId: 'a', amount: 2300 }),
      tx({ emailId: 'b', amount: 480 }),
      tx({ emailId: 'c', amount: 2300, date: '2026-06-07' }),
    ]);
    expect(out).toHaveLength(3);
  });

  it('should NOT merge two distinct same-day, same-amount merchant receipts', () => {
    // Two genuine purchases (e.g. two identical coffees) — neither is a bank
    // alert, so both must survive dedup (the over-merge fix).
    const out = dedupeTransactions([
      tx({ emailId: 'r1', merchant: 'Starbucks', amount: 350 }),
      tx({ emailId: 'r2', merchant: 'Starbucks', amount: 350 }),
    ]);
    expect(out).toHaveLength(2);
  });

  it('should drop a bank alert flagged via viaBankAlert even when its merchant is resolved', () => {
    // The alert's merchant was resolved to the real shop ("Amazon"), so only the
    // viaBankAlert flag distinguishes it from the receipt.
    const out = dedupeTransactions([
      tx({ emailId: 'receipt', merchant: 'Amazon' }),
      tx({ emailId: 'alert', merchant: 'Amazon', viaBankAlert: true }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.emailId).toBe('receipt');
  });
});

describe('runScanPipeline — receipt + bank alert for the same purchase', () => {
  const INBOX: RawEmail[] = [
    { id: 'rcpt', from: 'Amazon <auto@amazon.in>', subject: 'Your order invoice', snippet: 'Order total ₹2,300', date: '2026-06-06' },
    { id: 'bank', from: 'alerts@hdfcbank.net', subject: 'Txn alert', snippet: 'INR 2,300 debited at Amazon', date: '2026-06-06' },
  ];
  const result = runScanPipeline(INBOX, NOW);

  it('should count the purchase once, not twice', () => {
    expect(result.spend).toBe(2300);
  });
});

describe('runScanPipeline — report-month selection (partial current month)', () => {
  // Scan run on the 3rd of June: salary hasn't been credited this month yet, but
  // there is spend. The headline should fall back to the last month WITH income
  // (May), not compute a savings rate against an income-less June.
  const EARLY_JUNE = new Date('2026-06-03T09:00:00Z');
  const INBOX: RawEmail[] = [
    { id: 's5', from: 'payroll@acme.com', subject: 'Salary credited', snippet: 'INR 100000 credited', date: '2026-05-01' },
    { id: 'a5', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹1,000', date: '2026-05-06' },
    { id: 'a6', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹2,300', date: '2026-06-02' },
  ];
  const result = runScanPipeline(INBOX, EARLY_JUNE);

  it('should report the latest month that has income (May), not the empty current month', () => {
    expect(result.reportMonth).toBe('2026-05');
    expect(result.hasIncome).toBe(true);
    expect(result.income).toBe(100000);
    expect(result.spend).toBe(1000); // May Amazon, not June's 2300
    expect(result.report.savingsRatePct).not.toBeNull();
  });

  it('should mark hasIncome false and a null savings rate when no income exists at all', () => {
    const noIncome = runScanPipeline(
      [{ id: 'a6', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹2,300', date: '2026-06-02' }],
      EARLY_JUNE,
    );
    expect(noIncome.hasIncome).toBe(false);
    expect(noIncome.report.savingsRatePct).toBeNull();
    expect(noIncome.reportMonth).toBe('2026-06'); // latest month with any expense
  });
});

describe('runScanPipeline — oversize expense is surfaced, not silently dropped', () => {
  const INBOX: RawEmail[] = [
    { id: 'big', from: 'Realtor <billing@realtor.in>', subject: 'Rent receipt', snippet: 'Total paid ₹5,00,000', date: '2026-06-04' },
    { id: 'ok', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹2,300', date: '2026-06-05' },
  ];
  const result = runScanPipeline(INBOX, NOW);

  it('should exclude the over-cap charge from spend but report its count', () => {
    expect(result.spend).toBe(2300); // the 500k charge is NOT summed
    expect(result.excludedLargeExpenseCount).toBe(1);
  });
});

describe('runScanPipeline — multi-currency breakdown', () => {
  const INBOX: RawEmail[] = [
    { id: 'inr1', from: 'Swiggy <billing@swiggy.in>', subject: 'Order delivered', snippet: 'Total ₹480 paid', date: '2026-06-05' },
    { id: 'inr2', from: 'Amazon <auto@amazon.in>', subject: 'Order invoice', snippet: 'Order total ₹2,300', date: '2026-06-06' },
    { id: 'usd1', from: 'OpenAI <billing@openai.com>', subject: 'Receipt', snippet: 'You paid $20.00', date: '2026-06-06' },
  ];
  const result = runScanPipeline(INBOX, NOW);

  it('should report INR totals but still surface the USD spend (no FX, no silent drop)', () => {
    expect(result.currency).toBe('INR');
    expect(result.excludedCurrencyCount).toBe(1);
    const usd = result.currencyBreakdown.find((c) => c.currency === 'USD');
    expect(usd?.spend).toBe(20);
  });
});

describe('runScanPipeline — no financial emails', () => {
  const result = runScanPipeline(
    [{ id: 'x', from: 'news@blog.com', subject: 'Newsletter', snippet: 'Top stories', date: '2026-06-02' }],
    NOW,
  );

  it('should produce an all-zero, empty result without throwing', () => {
    expect(result.income).toBe(0);
    expect(result.spend).toBe(0);
    expect(result.subscriptionsSpend).toBe(0);
    expect(result.subscriptions).toEqual([]);
    expect(result.categories).toEqual([]);
    // No income ⇒ savings rate is null (not a misleading 0%).
    expect(result.report.savingsRatePct).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { runScanPipeline } from './pipeline';
import type { RawEmail } from './types';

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

  it('should aggregate categories from one-off spend', () => {
    const cats = result.categories.map((c) => c.category);
    expect(cats).toContain('Food');
    expect(cats).toContain('Shopping');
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

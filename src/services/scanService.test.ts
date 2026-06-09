import { describe, expect, it, vi } from 'vitest';
import { runScan } from './scanService';

function jsonRes(body: unknown): Response {
  return { ok: true, status: 200, json: () => Promise.resolve(body) } as unknown as Response;
}

const NOW = new Date('2026-06-08T12:00:00Z');

describe('runScan', () => {
  it('should fetch within the window and return pipeline results', async () => {
    const fetchImpl = vi.fn((url: string) => {
      expect(url).toContain('2025-06-07'); // window start = 366 days before NOW (URL-encoded filter)
      return Promise.resolve(
        jsonRes({
          value: [
            { id: '1', subject: 'Netflix receipt', bodyPreview: '₹649', receivedDateTime: '2026-05-03T00:00:00Z', from: { emailAddress: { address: 'info@netflix.com' } } },
            { id: '2', subject: 'Netflix receipt', bodyPreview: '₹649', receivedDateTime: '2026-06-03T00:00:00Z', from: { emailAddress: { address: 'info@netflix.com' } } },
            { id: '3', subject: 'Salary credited', bodyPreview: 'INR 100000 credited', receivedDateTime: '2026-06-01T00:00:00Z', from: { emailAddress: { address: 'payroll@acme.com' } } },
          ],
        }),
      );
    }) as unknown as typeof fetch;

    const result = await runScan({
      provider: 'microsoft',
      accessToken: 'tok',
      scanDays: 366,
      now: NOW,
      fetchImpl,
    });

    expect(result.subscriptions.find((s) => s.name === 'Netflix')?.frequency).toBe('monthly');
    expect(result.income).toBe(100000);
    expect(result.truncated).toBe(false);
  });

  it('should send all financial emails (but never non-financial) to the extractor', async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve(
        jsonRes({
          value: [
            // parseable deterministically (has ₹ amount)
            { id: 'a', subject: 'Netflix receipt', bodyPreview: '₹649', receivedDateTime: '2026-06-03T00:00:00Z', from: { emailAddress: { address: 'info@netflix.com' } } },
            // financial but unparseable (no amount in preview)
            { id: 'b', subject: 'Your payment confirmation', bodyPreview: 'Thanks for paying', receivedDateTime: '2026-06-04T00:00:00Z', from: { emailAddress: { address: 'billing@gym.example' } } },
            // not financial — must never reach the LLM
            { id: 'c', subject: 'Weekly newsletter', bodyPreview: 'Top stories', receivedDateTime: '2026-06-05T00:00:00Z', from: { emailAddress: { address: 'news@blog.com' } } },
          ],
        }),
      ),
    ) as unknown as typeof fetch;

    const enrich = vi.fn().mockResolvedValue([]);
    await runScan({ provider: 'microsoft', accessToken: 'tok', scanDays: 366, now: NOW, fetchImpl, enrich });

    expect(enrich).toHaveBeenCalledTimes(1);
    const seen = (enrich.mock.calls[0]![0] as { id: string }[]).map((c) => c.id).sort();
    expect(seen).toEqual(['a', 'b']); // both financial emails (LLM-first)
    expect(seen).not.toContain('c'); // never the non-financial newsletter
  });

  it('should drop LLM-extracted statement/limit amounts (guards apply to enrich output)', async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve(
        jsonRes({
          value: [
            // A credit-card statement email: the regex path rejects it, but the
            // LLM (below) wrongly returns the statement balance as a charge.
            { id: 's', subject: 'Your card statement', bodyPreview: 'Total amount due ₹2,50,000', receivedDateTime: '2026-06-04T00:00:00Z', from: { emailAddress: { address: 'billing@bank.example' } } },
            // A legitimate one-off receipt the LLM reads correctly (Swiggy is not a
            // recurring subscription, so it lands in one-off spend).
            { id: 'r', subject: 'Receipt', bodyPreview: 'paid ₹649', receivedDateTime: '2026-06-05T00:00:00Z', from: { emailAddress: { address: 'orders@swiggy.in' } } },
          ],
        }),
      ),
    ) as unknown as typeof fetch;

    // LLM returns BOTH — including the statement balance it should have skipped.
    const enrich = vi.fn().mockResolvedValue([
      { emailId: 's', merchant: 'Bank', amount: 250000, currency: 'INR', date: '2026-06-04', kind: 'expense' },
      { emailId: 'r', merchant: 'Swiggy', amount: 649, currency: 'INR', date: '2026-06-05', kind: 'expense' },
    ]);

    const result = await runScan({
      provider: 'microsoft',
      accessToken: 'tok',
      scanDays: 366,
      now: NOW,
      fetchImpl,
      enrich,
    });

    // The ₹2,50,000 statement balance must be filtered out; only the ₹649 charge counts.
    expect(result.transactions.some((t) => t.amount === 250000)).toBe(false);
    expect(result.spend).toBe(649);
  });
});

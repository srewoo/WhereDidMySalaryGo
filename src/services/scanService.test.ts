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

  it('should pass ONLY unparsed financial emails to the enricher', async () => {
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
    const seen = (enrich.mock.calls[0]![0] as { id: string }[]).map((c) => c.id);
    expect(seen).toEqual(['b']); // only the unparsed financial email
    expect(seen).not.toContain('a'); // already parsed
    expect(seen).not.toContain('c'); // not financial
  });
});

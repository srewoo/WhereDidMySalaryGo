import { describe, expect, it, vi } from 'vitest';
import { createEmailSource, mapGmailMessage, mapGraphMessage } from './source';

function jsonRes(body: unknown): Response {
  return { ok: true, status: 200, json: () => Promise.resolve(body) } as unknown as Response;
}

describe('mapGmailMessage', () => {
  it('should map headers + internalDate to a RawEmail', () => {
    const mail = mapGmailMessage({
      id: 'm1',
      snippet: 'You paid ₹649',
      internalDate: String(Date.UTC(2026, 5, 3)),
      payload: {
        headers: [
          { name: 'From', value: 'Netflix <info@netflix.com>' },
          { name: 'Subject', value: 'Your receipt' },
        ],
      },
    });
    expect(mail).toEqual({
      id: 'm1',
      from: 'Netflix <info@netflix.com>',
      subject: 'Your receipt',
      snippet: 'You paid ₹649',
      date: '2026-06-03',
    });
  });

  it('should return null without an id', () => {
    expect(mapGmailMessage({})).toBeNull();
  });
});

describe('mapGraphMessage', () => {
  it('should map a Graph message to a RawEmail', () => {
    const mail = mapGraphMessage({
      id: 'g1',
      subject: 'Order invoice',
      bodyPreview: 'Total ₹2,300',
      receivedDateTime: '2026-06-06T10:00:00Z',
      from: { emailAddress: { name: 'Amazon', address: 'auto@amazon.in' } },
    });
    expect(mail).toEqual({
      id: 'g1',
      from: 'Amazon <auto@amazon.in>',
      subject: 'Order invoice',
      snippet: 'Total ₹2,300',
      date: '2026-06-06',
    });
  });
});

describe('createEmailSource (Gmail list+get)', () => {
  it('should list then fetch message details', async () => {
    const fetchImpl = vi.fn((url: string) => {
      if (url.includes('/messages?')) return Promise.resolve(jsonRes({ messages: [{ id: 'm1' }] }));
      return Promise.resolve(
        jsonRes({
          id: 'm1',
          snippet: '₹649',
          internalDate: String(Date.UTC(2026, 5, 3)),
          payload: { headers: [{ name: 'From', value: 'info@netflix.com' }, { name: 'Subject', value: 'Receipt' }] },
        }),
      );
    }) as unknown as typeof fetch;

    const source = createEmailSource('google', 'tok', { fetchImpl });
    const { emails, truncated } = await source.fetchEmails('2025-06-08', 50);
    expect(emails).toHaveLength(1);
    expect(emails[0]!.subject).toBe('Receipt');
    expect(truncated).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2); // list + 1 detail
  });

  it('should follow nextPageToken and flag truncation at the limit', async () => {
    const fetchImpl = vi.fn((url: string) => {
      if (url.includes('/messages?')) {
        // Two list pages, each returning one id; second still has a token.
        const token = url.includes('pageToken=p1') ? 'p2' : 'p1';
        const id = url.includes('pageToken=p1') ? 'm2' : 'm1';
        return Promise.resolve(jsonRes({ messages: [{ id }], nextPageToken: token }));
      }
      return Promise.resolve(jsonRes({ id: 'x', snippet: '₹1', payload: { headers: [] } }));
    }) as unknown as typeof fetch;

    const source = createEmailSource('google', 'tok', { fetchImpl });
    const { emails, truncated } = await source.fetchEmails('2025-06-08', 2);
    expect(emails).toHaveLength(2);
    expect(truncated).toBe(true); // more pages remained
  });
});

describe('createEmailSource (Graph)', () => {
  it('should fetch the message list in one call', async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve(
        jsonRes({
          value: [
            {
              id: 'g1',
              subject: 'Invoice',
              bodyPreview: '₹2,300',
              receivedDateTime: '2026-06-06T10:00:00Z',
              from: { emailAddress: { address: 'auto@amazon.in' } },
            },
          ],
        }),
      ),
    ) as unknown as typeof fetch;
    const source = createEmailSource('microsoft', 'tok', { fetchImpl });
    const { emails } = await source.fetchEmails('2025-06-08', 50);
    expect(emails).toHaveLength(1);
    expect(emails[0]!.from).toContain('amazon.in');
  });
});

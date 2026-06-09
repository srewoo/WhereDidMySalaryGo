import { describe, expect, it, vi } from 'vitest';
import {
  buildGmailQuery,
  createEmailSource,
  gmailBodyText,
  htmlToText,
  mapGmailMessage,
  mapGraphMessage,
} from './source';

/** Encode a string as Gmail-style base64url (ASCII inputs only, for tests). */
const b64url = (s: string): string => btoa(s).replace(/\+/g, '-').replace(/\//g, '_');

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

  it('should read the amount from the decoded body, not just the snippet', () => {
    const mail = mapGmailMessage({
      id: 'm',
      snippet: 'Payslip ready', // preview has no amount…
      internalDate: String(Date.UTC(2026, 5, 1)),
      payload: {
        mimeType: 'text/plain',
        headers: [
          { name: 'From', value: 'payroll@acme.com' },
          { name: 'Subject', value: 'Salary' },
        ],
        body: { data: b64url('Your salary of Rs 150000 has been credited.') },
      },
    });
    expect(mail!.snippet).toContain('150000'); // …the body does, and we use it
  });
});

describe('htmlToText', () => {
  it('should strip tags and collapse whitespace', () => {
    expect(htmlToText('<p>Total&nbsp;<b>Rs 99</b></p>')).toBe('Total Rs 99');
  });
});

describe('gmailBodyText', () => {
  it('should prefer text/plain over text/html', () => {
    const payload = {
      parts: [
        { mimeType: 'text/html', body: { data: b64url('<p>HTML version</p>') } },
        { mimeType: 'text/plain', body: { data: b64url('PLAIN version') } },
      ],
    };
    expect(gmailBodyText(payload)).toBe('PLAIN version');
  });

  it('should fall back to html when there is no plain part', () => {
    const payload = { mimeType: 'text/html', body: { data: b64url('<b>credited Rs 150000</b>') } };
    expect(gmailBodyText(payload)).toContain('150000');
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

  it('should prefer the full HTML body over the short preview', () => {
    const mail = mapGraphMessage({
      id: 'g2',
      subject: 'Salary',
      bodyPreview: 'Payslip',
      body: { contentType: 'html', content: '<p>Your salary of ₹1,50,000 was credited.</p>' },
      receivedDateTime: '2026-06-01T00:00:00Z',
      from: { emailAddress: { address: 'payroll@acme.com' } },
    });
    expect(mail!.snippet).toContain('1,50,000');
  });
});

describe('buildGmailQuery', () => {
  it('should bound by date and OR the financial keywords', () => {
    const q = buildGmailQuery('2025-06-08');
    expect(q).toContain('after:2025/06/08');
    expect(q).toContain('receipt');
    expect(q).toContain('salary');
    expect(q).toContain(' OR ');
  });
});

describe('createEmailSource (Gmail list+get)', () => {
  it('should send the financial query in the list call', async () => {
    let listUrl = '';
    const fetchImpl = vi.fn((url: string) => {
      if (url.includes('/messages?')) {
        listUrl = url;
        return Promise.resolve(jsonRes({ messages: [] }));
      }
      return Promise.resolve(jsonRes({ id: 'x', payload: { headers: [] } }));
    }) as unknown as typeof fetch;
    await createEmailSource('google', 'tok', { fetchImpl }).fetchEmails('2025-06-08', 50);
    // The keywords are URL-encoded in the query string.
    expect(decodeURIComponent(listUrl)).toContain('receipt OR');
    expect(decodeURIComponent(listUrl)).toContain('after:2025/06/08');
  });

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

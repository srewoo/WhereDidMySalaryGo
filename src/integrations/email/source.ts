import type { EmailProviderId } from '../../domain/auth/providers';
import type { RawEmail } from '../../domain/agents/types';
import { FINANCIAL_QUERY_TERMS } from '../../domain/agents/discoveryAgent';

export interface FetchResult {
  readonly emails: RawEmail[];
  /** True when more messages matched than `limit` allowed us to pull. */
  readonly truncated: boolean;
}

/** Read-only source of inbox messages within a date window. */
export interface EmailSource {
  /** Fetch up to `limit` emails dated on/after `sinceDate` (YYYY-MM-DD). */
  fetchEmails(sinceDate: string, limit: number): Promise<FetchResult>;
}

interface SourceDeps {
  fetchImpl?: typeof fetch;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 25; // hard guard against runaway paging
/** Cap simultaneous per-message detail fetches so we don't trip 429s. */
const FETCH_CONCURRENCY = 12;
const FETCH_RETRIES = 2;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** GET with a small bounded retry on 429/5xx (the email APIs throttle). */
async function getWithRetry(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<Response> {
  let last: Response | undefined;
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    const res = await fetchImpl(url, init);
    if (res.ok || (res.status !== 429 && res.status < 500)) return res;
    last = res;
    if (attempt < FETCH_RETRIES) await sleep(300 * 2 ** attempt);
  }
  return last as Response;
}

/** Runs `fn` over `items` with at most `limit` in flight at once. */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) || 0 }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i] as T);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Gmail search query: financial keywords OR'd, bounded by the date window. */
export function buildGmailQuery(sinceDate: string): string {
  const terms = FINANCIAL_QUERY_TERMS.map((t) => (t.includes(' ') ? `"${t}"` : t)).join(' OR ');
  return `after:${sinceDate.replace(/-/g, '/')} (${terms})`;
}

// ---------------------------------------------------------------- Gmail -----

interface GmailHeader {
  name: string;
  value: string;
}
interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}
interface GmailMessage {
  id?: string;
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart & { headers?: GmailHeader[] };
}

/**
 * Keep parsed text bounded so the amount regex stays cheap on long emails.
 * Set generously: payslips / bank statements are long and the headline figure
 * (gross/net salary, EMI total) often appears well below the fold — too small a
 * cap makes us grab an earlier partial line item instead of the real total.
 */
const MAX_BODY_CHARS = 20000;

/** Decodes Gmail's base64url body data to a string (best-effort). */
function decodeBase64Url(data: string): string {
  const b64 = data.replace(/-/g, '+').replace(/_/g, '/');
  try {
    // Handles UTF-8 bytes that atob alone would mangle.
    return decodeURIComponent(escape(atob(b64)));
  } catch {
    try {
      return atob(b64);
    } catch {
      return '';
    }
  }
}

/** Strips HTML to readable text (tables/spacing collapsed). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Walks a Gmail MIME tree, preferring text/plain then text/html. */
export function gmailBodyText(payload?: GmailPart): string {
  const plain: string[] = [];
  const html: string[] = [];
  const walk = (part?: GmailPart): void => {
    if (!part) return;
    part.parts?.forEach(walk);
    const data = part.body?.data;
    if (!data) return;
    if (part.mimeType === 'text/plain') plain.push(decodeBase64Url(data));
    else if (part.mimeType === 'text/html') html.push(htmlToText(decodeBase64Url(data)));
  };
  walk(payload);
  return (plain.join(' ').trim() || html.join(' ').trim()).slice(0, MAX_BODY_CHARS);
}

export function mapGmailMessage(msg: GmailMessage): RawEmail | null {
  if (!msg.id) return null;
  const headers = msg.payload?.headers ?? [];
  const header = (name: string): string =>
    headers.find((h) => h.name.toLowerCase() === name)?.value ?? '';
  const date = msg.internalDate
    ? new Date(Number(msg.internalDate)).toISOString().slice(0, 10)
    : header('date')
      ? new Date(header('date')).toISOString().slice(0, 10)
      : '';
  // Prefer the decoded body (where amounts usually live); fall back to the
  // short preview snippet so a body-less message still contributes something.
  const body = gmailBodyText(msg.payload);
  return {
    id: msg.id,
    from: header('from'),
    subject: header('subject'),
    snippet: body || (msg.snippet ?? ''),
    date,
  };
}

function gmailSource(accessToken: string, fetchImpl: typeof fetch): EmailSource {
  const auth = { authorization: `Bearer ${accessToken}` };
  return {
    async fetchEmails(sinceDate, limit) {
      // Server-side financial pre-filter: only download likely-financial mail,
      // across the WHOLE window, instead of the latest N of the entire inbox.
      const q = encodeURIComponent(buildGmailQuery(sinceDate));
      const ids: { id: string }[] = [];
      let pageToken: string | undefined;
      let truncated = false;

      for (let page = 0; page < MAX_PAGES; page++) {
        const tokenParam = pageToken ? `&pageToken=${pageToken}` : '';
        const res = await getWithRetry(
          fetchImpl,
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${PAGE_SIZE}&q=${q}${tokenParam}`,
          { headers: auth },
        );
        if (!res.ok) throw new Error(`Gmail list failed (${res.status})`);
        const body = (await res.json()) as { messages?: { id: string }[]; nextPageToken?: string };
        ids.push(...(body.messages ?? []));
        pageToken = body.nextPageToken;
        if (ids.length >= limit) {
          truncated = ids.length > limit || Boolean(pageToken);
          break;
        }
        if (!pageToken) break;
      }

      const wanted = ids.slice(0, limit);
      // Bounded concurrency + retry: a failed detail fetch drops that one email,
      // never the whole scan; the cap avoids hammering the API into 429s.
      const results = await mapWithConcurrency(wanted, FETCH_CONCURRENCY, async ({ id }) => {
        try {
          // format=full returns the headers AND the body parts so we can read
          // the real amount (salary/bank emails put it in the body, not the snippet).
          const res = await getWithRetry(
            fetchImpl,
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`,
            { headers: auth },
          );
          if (!res.ok) return null;
          return mapGmailMessage((await res.json()) as GmailMessage);
        } catch {
          return null;
        }
      });
      const emails = results.filter((m): m is RawEmail => m !== null);
      return { emails, truncated };
    },
  };
}

// -------------------------------------------------------------- Outlook -----

interface GraphMessage {
  id?: string;
  subject?: string;
  bodyPreview?: string;
  body?: { contentType?: string; content?: string };
  receivedDateTime?: string;
  from?: { emailAddress?: { name?: string; address?: string } };
}

export function mapGraphMessage(msg: GraphMessage): RawEmail | null {
  if (!msg.id) return null;
  const name = msg.from?.emailAddress?.name;
  const address = msg.from?.emailAddress?.address;
  const from = name && address ? `${name} <${address}>` : (address ?? name ?? '');
  // Prefer the full body (amounts live there) over the short bodyPreview.
  const raw = msg.body?.content ?? '';
  const bodyText = (msg.body?.contentType ?? '').toLowerCase() === 'html' ? htmlToText(raw) : raw.trim();
  const text = (bodyText || msg.bodyPreview || '').slice(0, MAX_BODY_CHARS);
  return {
    id: msg.id,
    from,
    subject: msg.subject ?? '',
    snippet: text,
    date: msg.receivedDateTime ? msg.receivedDateTime.slice(0, 10) : '',
  };
}

function outlookSource(accessToken: string, fetchImpl: typeof fetch): EmailSource {
  const headers = { authorization: `Bearer ${accessToken}` };
  return {
    async fetchEmails(sinceDate, limit) {
      const filter = encodeURIComponent(`receivedDateTime ge ${sinceDate}T00:00:00Z`);
      let url: string | undefined =
        `https://graph.microsoft.com/v1.0/me/messages?$top=${PAGE_SIZE}` +
        `&$select=from,subject,bodyPreview,body,receivedDateTime&$filter=${filter}`;
      const raw: GraphMessage[] = [];
      let truncated = false;

      for (let page = 0; page < MAX_PAGES && url; page++) {
        const res = await getWithRetry(fetchImpl, url, { headers });
        if (!res.ok) throw new Error(`Graph list failed (${res.status})`);
        const body = (await res.json()) as { value?: GraphMessage[]; '@odata.nextLink'?: string };
        raw.push(...(body.value ?? []));
        url = body['@odata.nextLink'];
        if (raw.length >= limit) {
          truncated = raw.length > limit || Boolean(url);
          break;
        }
      }

      const emails = raw
        .slice(0, limit)
        .map(mapGraphMessage)
        .filter((m): m is RawEmail => m !== null);
      return { emails, truncated };
    },
  };
}

export function createEmailSource(
  provider: EmailProviderId,
  accessToken: string,
  deps: SourceDeps = {},
): EmailSource {
  // Bind to globalThis — a bare `fetch` reference throws "Illegal invocation".
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  return provider === 'google'
    ? gmailSource(accessToken, fetchImpl)
    : outlookSource(accessToken, fetchImpl);
}

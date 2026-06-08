import type { EmailProviderId } from '../../domain/auth/providers';
import type { RawEmail } from '../../domain/agents/types';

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

// ---------------------------------------------------------------- Gmail -----

interface GmailHeader {
  name: string;
  value: string;
}
interface GmailMessage {
  id?: string;
  snippet?: string;
  internalDate?: string;
  payload?: { headers?: GmailHeader[] };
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
  return {
    id: msg.id,
    from: header('from'),
    subject: header('subject'),
    snippet: msg.snippet ?? '',
    date,
  };
}

function gmailSource(accessToken: string, fetchImpl: typeof fetch): EmailSource {
  const auth = { authorization: `Bearer ${accessToken}` };
  return {
    async fetchEmails(sinceDate, limit) {
      const q = encodeURIComponent(`after:${sinceDate.replace(/-/g, '/')}`);
      const ids: { id: string }[] = [];
      let pageToken: string | undefined;
      let truncated = false;

      for (let page = 0; page < MAX_PAGES; page++) {
        const tokenParam = pageToken ? `&pageToken=${pageToken}` : '';
        const res = await fetchImpl(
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
      // allSettled so one failed detail fetch drops that email, not the scan.
      const results = await Promise.allSettled(
        wanted.map(async ({ id }) => {
          const res = await fetchImpl(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
            { headers: auth },
          );
          if (!res.ok) return null;
          return mapGmailMessage((await res.json()) as GmailMessage);
        }),
      );
      const emails = results
        .map((r) => (r.status === 'fulfilled' ? r.value : null))
        .filter((m): m is RawEmail => m !== null);
      return { emails, truncated };
    },
  };
}

// -------------------------------------------------------------- Outlook -----

interface GraphMessage {
  id?: string;
  subject?: string;
  bodyPreview?: string;
  receivedDateTime?: string;
  from?: { emailAddress?: { name?: string; address?: string } };
}

export function mapGraphMessage(msg: GraphMessage): RawEmail | null {
  if (!msg.id) return null;
  const name = msg.from?.emailAddress?.name;
  const address = msg.from?.emailAddress?.address;
  const from = name && address ? `${name} <${address}>` : (address ?? name ?? '');
  return {
    id: msg.id,
    from,
    subject: msg.subject ?? '',
    snippet: msg.bodyPreview ?? '',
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
        `&$select=from,subject,bodyPreview,receivedDateTime&$filter=${filter}`;
      const raw: GraphMessage[] = [];
      let truncated = false;

      for (let page = 0; page < MAX_PAGES && url; page++) {
        const res = await fetchImpl(url, { headers });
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
  const fetchImpl = deps.fetchImpl ?? fetch;
  return provider === 'google'
    ? gmailSource(accessToken, fetchImpl)
    : outlookSource(accessToken, fetchImpl);
}

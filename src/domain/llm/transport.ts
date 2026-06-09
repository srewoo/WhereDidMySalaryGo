/** HTTP transport for LLM calls: timeout + bounded retry with backoff. */

export class LlmError extends Error {
  constructor(
    message: string,
    readonly kind: 'auth' | 'rate_limit' | 'server' | 'network' | 'timeout' | 'bad_response',
    readonly status?: number,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export interface TransportOptions {
  /** Total attempts = retries + 1. Default 3 retries (PRD §8 AI practices). */
  retries?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
  /** Caller-supplied cancellation, merged with the timeout. */
  signal?: AbortSignal;
  /** Injectable sleeper so tests run instantly. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable fetch for testability; defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function backoffDelay(attempt: number, base: number): number {
  const exp = base * 2 ** attempt;
  return exp + Math.floor(Math.random() * base); // jitter
}

function classify(status: number): LlmError['kind'] {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'rate_limit';
  return 'server';
}

/** POSTs JSON and returns the parsed body, retrying transient failures. */
export async function fetchJson(
  url: string,
  init: RequestInit,
  opts: TransportOptions = {},
): Promise<unknown> {
  const {
    retries = 3,
    timeoutMs = 45_000,
    baseDelayMs = 400,
    signal,
    sleep = defaultSleep,
    // Bind to globalThis — a bare `fetch` reference throws "Illegal invocation".
    fetchImpl = globalThis.fetch.bind(globalThis),
  } = opts;

  let lastError: LlmError = new LlmError('Request failed', 'network');

  for (let attempt = 0; attempt <= retries; attempt++) {
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), timeoutMs);
    const onAbort = (): void => timeout.abort();
    signal?.addEventListener('abort', onAbort);

    try {
      const res = await fetchImpl(url, { ...init, signal: timeout.signal });
      if (res.ok) return (await res.json()) as unknown;

      const kind = classify(res.status);
      // Surface the provider's own error text so failures are actionable.
      let detail = '';
      try {
        detail = (await res.text()).slice(0, 200).replace(/\s+/g, ' ').trim();
      } catch {
        /* body unavailable */
      }
      lastError = new LlmError(
        `Provider error ${res.status}${detail ? `: ${detail}` : ''}`,
        kind,
        res.status,
      );
      // Throw now unless the status is retryable AND we have attempts left.
      if (!RETRYABLE_STATUS.has(res.status) || attempt === retries) throw lastError;
    } catch (err) {
      // An LlmError here was already judged non-retryable above — surface it.
      if (err instanceof LlmError) throw err;
      if (signal?.aborted) {
        throw new LlmError('Request cancelled', 'network');
      } else if (timeout.signal.aborted) {
        lastError = new LlmError('Request timed out', 'timeout');
        if (attempt === retries) throw lastError;
      } else {
        lastError = new LlmError('Network error', 'network');
        if (attempt === retries) throw lastError;
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }

    await sleep(backoffDelay(attempt, baseDelayMs));
  }

  throw lastError;
}

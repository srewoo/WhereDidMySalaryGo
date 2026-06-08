import type { LlmProviderId } from './providers';
import type { ChatMessage, CompleteOptions } from './messages';
import { ADAPTERS } from './adapters';
import { fetchJson, LlmError, type TransportOptions } from './transport';

export interface KeyVerification {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface LlmClient {
  /** Runs a chat completion and returns the assistant text. */
  complete(messages: readonly ChatMessage[], opts?: CompleteOptions): Promise<string>;
  /** Cheap live check that the key works (1-token ping). */
  verifyKey(opts?: CompleteOptions): Promise<KeyVerification>;
}

/**
 * Builds a provider-agnostic client around the user's BYO key.
 * `transport` is injectable so tests can supply a fake fetch / sleeper.
 */
export function createLlmClient(
  provider: LlmProviderId,
  apiKey: string,
  model: string,
  transport: TransportOptions = {},
): LlmClient {
  const adapter = ADAPTERS[provider];

  async function complete(
    messages: readonly ChatMessage[],
    opts: CompleteOptions = {},
  ): Promise<string> {
    const { url, init } = adapter.buildRequest(apiKey, model, messages, opts);
    const json = await fetchJson(url, init, {
      ...transport,
      ...(opts.signal ? { signal: opts.signal } : {}),
      ...(opts.timeoutMs ? { timeoutMs: opts.timeoutMs } : {}),
    });
    return adapter.parseContent(json);
  }

  async function verifyKey(opts: CompleteOptions = {}): Promise<KeyVerification> {
    try {
      await complete([{ role: 'user', content: 'ping' }], { maxTokens: 1, ...opts });
      return { ok: true };
    } catch (err) {
      if (err instanceof LlmError) {
        if (err.kind === 'auth') return { ok: false, reason: 'Key rejected by provider' };
        if (err.kind === 'rate_limit')
          return { ok: false, reason: 'Rate limited — try again shortly' };
        if (err.kind === 'timeout') return { ok: false, reason: 'Provider timed out' };
        return { ok: false, reason: 'Could not reach provider' };
      }
      return { ok: false, reason: 'Unexpected error' };
    }
  }

  return { complete, verifyKey };
}

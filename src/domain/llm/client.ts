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
      await complete([{ role: 'user', content: 'ping' }], { maxTokens: 16, ...opts });
      return { ok: true };
    } catch (err) {
      if (err instanceof LlmError) {
        if (err.kind === 'auth') return { ok: false, reason: 'Key rejected by provider' };
        if (err.kind === 'rate_limit')
          return { ok: false, reason: 'Rate limited — try again shortly' };
        if (err.kind === 'timeout') return { ok: false, reason: 'Provider timed out' };
        if (err.kind === 'network') return { ok: false, reason: 'Could not reach provider' };
        // bad_response = the provider returned a 2xx we couldn't extract text from
        // (e.g. a reasoning model that spent the tiny ping budget on thinking and
        // emitted no content). The key was still ACCEPTED — that's all we verify.
        if (err.kind === 'bad_response') return { ok: true };
        // server error → show the provider's real message.
        return { ok: false, reason: err.message };
      }
      return { ok: false, reason: 'Unexpected error' };
    }
  }

  return { complete, verifyKey };
}

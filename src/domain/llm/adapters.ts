import { findModel, type LlmProviderId } from './providers';
import type { ChatMessage, CompleteOptions } from './messages';
import { LlmError } from './transport';

export interface BuiltRequest {
  readonly url: string;
  readonly init: RequestInit;
}

export interface ProviderAdapter {
  buildRequest(
    apiKey: string,
    model: string,
    messages: readonly ChatMessage[],
    opts: CompleteOptions,
  ): BuiltRequest;
  parseContent(json: unknown): string;
}

const DEFAULT_MAX_TOKENS = 1024;

function asRecord(json: unknown): Record<string, unknown> {
  if (typeof json !== 'object' || json === null) {
    throw new LlmError('Malformed provider response', 'bad_response');
  }
  return json as Record<string, unknown>;
}

function splitSystem(messages: readonly ChatMessage[]): {
  system: string;
  rest: ChatMessage[];
} {
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const rest = messages.filter((m) => m.role !== 'system');
  return { system, rest };
}

/** OpenAI Chat Completions. */
const openai: ProviderAdapter = {
  buildRequest(apiKey, model, messages, opts) {
    const reasoning = findModel('openai', model)?.reasoning ?? false;
    const body: Record<string, unknown> = {
      model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      // Reasoning models require max_completion_tokens; it also works for chat models.
      max_completion_tokens: opts.maxTokens ?? DEFAULT_MAX_TOKENS,
    };
    // Reasoning models only allow the default temperature — omit it.
    if (!reasoning) body.temperature = opts.temperature ?? 0.2;
    return {
      url: 'https://api.openai.com/v1/chat/completions',
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      },
    };
  },
  parseContent(json) {
    const choices = asRecord(json).choices;
    const first = Array.isArray(choices) ? (choices[0] as Record<string, unknown>) : undefined;
    const message = first?.message as Record<string, unknown> | undefined;
    const content = message?.content;
    if (typeof content !== 'string') throw new LlmError('Empty OpenAI response', 'bad_response');
    return content;
  },
};

/** Anthropic Messages API. System prompt is a top-level field. */
const anthropic: ProviderAdapter = {
  buildRequest(apiKey, model, messages, opts) {
    const { system, rest } = splitSystem(messages);
    const reasoning = findModel('anthropic', model)?.reasoning ?? false;
    // Extended-thinking models require temperature = 1; others use a low temp.
    const temperature = reasoning ? 1 : (opts.temperature ?? 0.2);
    return {
      url: 'https://api.anthropic.com/v1/messages',
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          // Required for direct browser (side-panel) calls.
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: opts.maxTokens ?? DEFAULT_MAX_TOKENS,
          temperature,
          ...(system ? { system } : {}),
          messages: rest.map((m) => ({ role: m.role, content: m.content })),
        }),
      },
    };
  },
  parseContent(json) {
    const content = asRecord(json).content;
    const first = Array.isArray(content) ? (content[0] as Record<string, unknown>) : undefined;
    const text = first?.text;
    if (typeof text !== 'string') throw new LlmError('Empty Anthropic response', 'bad_response');
    return text;
  },
};

/** Google Gemini generateContent. Key is a query param; roles are user/model. */
const google: ProviderAdapter = {
  buildRequest(apiKey, model, messages, opts) {
    const { system, rest } = splitSystem(messages);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    return {
      url,
      init: {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          contents: rest.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: {
            maxOutputTokens: opts.maxTokens ?? DEFAULT_MAX_TOKENS,
            temperature: opts.temperature ?? 0.2,
          },
        }),
      },
    };
  },
  parseContent(json) {
    const candidates = asRecord(json).candidates;
    const first = Array.isArray(candidates)
      ? (candidates[0] as Record<string, unknown>)
      : undefined;
    const content = first?.content as Record<string, unknown> | undefined;
    const parts = content?.parts;
    const part = Array.isArray(parts) ? (parts[0] as Record<string, unknown>) : undefined;
    const text = part?.text;
    if (typeof text !== 'string') throw new LlmError('Empty Gemini response', 'bad_response');
    return text;
  },
};

export const ADAPTERS: Readonly<Record<LlmProviderId, ProviderAdapter>> = {
  openai,
  anthropic,
  google,
};

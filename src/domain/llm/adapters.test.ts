import { describe, expect, it } from 'vitest';
import { ADAPTERS } from './adapters';
import type { ChatMessage } from './messages';

const messages: ChatMessage[] = [
  { role: 'system', content: 'You are a finance coach.' },
  { role: 'user', content: 'How am I doing?' },
];

function bodyOf(init: RequestInit): Record<string, unknown> {
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

describe('OpenAI adapter', () => {
  it('should build a bearer-authed chat request with all messages', () => {
    const { url, init } = ADAPTERS.openai.buildRequest('sk-x', 'gpt-5', messages, {
      maxTokens: 100,
    });
    expect(url).toContain('openai.com');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer sk-x');
    const body = bodyOf(init);
    expect(body.model).toBe('gpt-5');
    expect(body.max_completion_tokens).toBe(100);
    expect(body.max_tokens).toBeUndefined();
    expect((body.messages as unknown[]).length).toBe(2);
  });

  it('should omit temperature for reasoning models (gpt-5 family)', () => {
    const { init } = ADAPTERS.openai.buildRequest('sk-x', 'gpt-5-mini', messages, {});
    expect(bodyOf(init).temperature).toBeUndefined();
  });

  it('should parse content from choices[0].message.content', () => {
    const text = ADAPTERS.openai.parseContent({ choices: [{ message: { content: 'hi' } }] });
    expect(text).toBe('hi');
  });

  it('should throw on a malformed response', () => {
    expect(() => ADAPTERS.openai.parseContent({ choices: [] })).toThrow();
  });
});

describe('Anthropic adapter', () => {
  it('should hoist system out of messages and set required headers', () => {
    const { url, init } = ADAPTERS.anthropic.buildRequest(
      'sk-ant',
      'claude-opus-4-8',
      messages,
      {},
    );
    expect(url).toContain('anthropic.com');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-ant');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    const body = bodyOf(init);
    expect(body.system).toBe('You are a finance coach.');
    expect((body.messages as unknown[]).length).toBe(1); // system removed
  });

  it('should parse content[0].text', () => {
    expect(ADAPTERS.anthropic.parseContent({ content: [{ text: 'yo' }] })).toBe('yo');
  });
});

describe('Google adapter', () => {
  it('should put model + key in the URL and map roles', () => {
    const msgs: ChatMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'assistant', content: 'prev' },
      { role: 'user', content: 'q' },
    ];
    const { url, init } = ADAPTERS.google.buildRequest('AIza-key', 'gemini-3-pro', msgs, {});
    expect(url).toContain('gemini-3-pro:generateContent');
    expect(url).toContain('key=AIza-key');
    const body = bodyOf(init);
    expect(body.systemInstruction).toBeDefined();
    const contents = body.contents as { role: string }[];
    expect(contents[0]!.role).toBe('model'); // assistant → model
    expect(contents[1]!.role).toBe('user');
  });

  it('should parse candidates[0].content.parts[0].text', () => {
    const text = ADAPTERS.google.parseContent({
      candidates: [{ content: { parts: [{ text: 'g' }] } }],
    });
    expect(text).toBe('g');
  });

  it('should throw on a malformed response', () => {
    expect(() => ADAPTERS.google.parseContent({})).toThrow();
  });
});

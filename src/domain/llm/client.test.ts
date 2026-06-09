import { describe, expect, it, vi } from 'vitest';
import { createLlmClient } from './client';

function res(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

const fast = { sleep: () => Promise.resolve(), baseDelayMs: 0 };

describe('createLlmClient.complete', () => {
  it('should call the provider and return assistant text', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(200, { content: [{ text: 'Save more!' }] }));
    const client = createLlmClient('anthropic', 'sk-ant-x', 'claude-haiku-4-5', {
      ...fast,
      fetchImpl,
    });
    const out = await client.complete([{ role: 'user', content: 'hi' }]);
    expect(out).toBe('Save more!');
    const calledUrl = fetchImpl.mock.calls[0]![0] as string;
    expect(calledUrl).toContain('anthropic.com');
  });

  it('should route OpenAI through the right endpoint', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(res(200, { choices: [{ message: { content: 'ok' } }] }));
    const client = createLlmClient('openai', 'sk-x', 'gpt-5-mini', { ...fast, fetchImpl });
    expect(await client.complete([{ role: 'user', content: 'hi' }])).toBe('ok');
    expect(fetchImpl.mock.calls[0]![0]).toContain('openai.com');
  });
});

describe('createLlmClient.verifyKey', () => {
  it('should return ok when the ping succeeds', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(200, { content: [{ text: 'pong' }] }));
    const client = createLlmClient('anthropic', 'sk-ant-x', 'claude-haiku-4-5', {
      ...fast,
      fetchImpl,
    });
    expect(await client.verifyKey()).toEqual({ ok: true });
  });

  it('should treat an accepted 2xx with empty content as a valid key', async () => {
    // gpt-5-mini (reasoning) can spend the tiny ping budget on thinking and
    // return a 200 with no message content. The key is still valid.
    const fetchImpl = vi.fn().mockResolvedValue(res(200, { choices: [{ message: {} }] }));
    const client = createLlmClient('openai', 'sk-x', 'gpt-5-mini', { ...fast, fetchImpl });
    expect(await client.verifyKey()).toEqual({ ok: true });
  });

  it('should map a 401 to a rejected-key result', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(401, {}));
    const client = createLlmClient('openai', 'sk-bad', 'gpt-5-mini', { ...fast, fetchImpl });
    const v = await client.verifyKey();
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/rejected/i);
  });

  it('should map exhausted rate limits to a friendly reason', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(429, {}));
    const client = createLlmClient('openai', 'sk-x', 'gpt-5-mini', {
      ...fast,
      retries: 1,
      fetchImpl,
    });
    const v = await client.verifyKey();
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/rate limit/i);
  });
});

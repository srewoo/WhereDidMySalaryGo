import { describe, expect, it, vi } from 'vitest';
import { fetchJson, LlmError } from './transport';

function res(status: number, body: unknown = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

const fast = { sleep: () => Promise.resolve(), baseDelayMs: 0 };

describe('fetchJson', () => {
  it('should return parsed JSON on 200', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(200, { hello: 'world' }));
    const out = await fetchJson('u', {}, { ...fast, fetchImpl });
    expect(out).toEqual({ hello: 'world' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('should retry on 429 then succeed', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(res(429))
      .mockResolvedValueOnce(res(429))
      .mockResolvedValueOnce(res(200, { ok: true }));
    const out = await fetchJson('u', {}, { ...fast, fetchImpl });
    expect(out).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('should not retry on 401 and surface an auth error', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(401));
    await expect(fetchJson('u', {}, { ...fast, fetchImpl })).rejects.toMatchObject({
      kind: 'auth',
      status: 401,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('should not retry on a non-retryable 400', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(400));
    await expect(fetchJson('u', {}, { ...fast, fetchImpl })).rejects.toBeInstanceOf(LlmError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('should give up after exhausting retries on 503', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(503));
    await expect(fetchJson('u', {}, { ...fast, retries: 2, fetchImpl })).rejects.toMatchObject({
      kind: 'server',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('should retry network errors then throw', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(fetchJson('u', {}, { ...fast, retries: 1, fetchImpl })).rejects.toMatchObject({
      kind: 'network',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('should classify a timeout when the request aborts', async () => {
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    await expect(
      fetchJson('u', {}, { ...fast, retries: 0, timeoutMs: 1, fetchImpl }),
    ).rejects.toMatchObject({ kind: 'timeout' });
  });
});

import { webcrypto } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { connectEmail, ConnectError, type IdentityDeps } from './identity';

const crypto = webcrypto as unknown as Crypto;

function jsonRes(body: unknown): Response {
  return { ok: true, status: 200, json: () => Promise.resolve(body) } as unknown as Response;
}

/** fetch that answers the token endpoint then the userinfo endpoint. */
function fakeFetch(email = 'me@gmail.com'): typeof fetch {
  return vi.fn((url: string) => {
    if (url.includes('token')) return Promise.resolve(jsonRes({ access_token: 'at-123' }));
    return Promise.resolve(jsonRes({ email }));
  }) as unknown as typeof fetch;
}

function deps(overrides: Partial<IdentityDeps> = {}): IdentityDeps {
  return {
    clientId: 'client-123',
    redirectUri: 'https://ext.chromiumapp.org/',
    // Echo the state from the auth URL back, plus a code — like a real server.
    launchWebAuthFlow: (authUrl: string) => {
      const state = new URL(authUrl).searchParams.get('state') ?? '';
      return Promise.resolve(`https://ext.chromiumapp.org/?code=AUTH&state=${state}`);
    },
    fetchImpl: fakeFetch(),
    crypto,
    now: () => new Date('2026-06-08T00:00:00Z'),
    ...overrides,
  };
}

describe('connectEmail', () => {
  it('should complete the PKCE flow and return a connection + access token', async () => {
    const { connection, accessToken } = await connectEmail('google', deps());
    expect(connection).toEqual({
      provider: 'google',
      email: 'me@gmail.com',
      connectedAt: '2026-06-08',
      scopes: ['https://www.googleapis.com/auth/gmail.readonly', 'openid', 'email'],
    });
    expect(accessToken).toBe('at-123');
  });

  it('should read Microsoft email from userPrincipalName', async () => {
    const fetchImpl = vi.fn((url: string) => {
      if (url.includes('token')) return Promise.resolve(jsonRes({ access_token: 'at' }));
      return Promise.resolve(jsonRes({ userPrincipalName: 'me@outlook.com' }));
    }) as unknown as typeof fetch;
    const { connection } = await connectEmail('microsoft', deps({ fetchImpl }));
    expect(connection.email).toBe('me@outlook.com');
  });

  it('should throw when the user denies authorization', async () => {
    const d = deps({
      launchWebAuthFlow: () => Promise.resolve('https://ext.chromiumapp.org/?error=access_denied'),
    });
    await expect(connectEmail('google', d)).rejects.toBeInstanceOf(ConnectError);
  });

  it('should reject a state mismatch (CSRF guard)', async () => {
    const d = deps({
      launchWebAuthFlow: () =>
        Promise.resolve('https://ext.chromiumapp.org/?code=AUTH&state=WRONG'),
    });
    await expect(connectEmail('google', d)).rejects.toThrow(/state mismatch/i);
  });

  it('should throw when the token response has no access_token', async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(jsonRes({}))) as unknown as typeof fetch;
    await expect(connectEmail('google', deps({ fetchImpl }))).rejects.toThrow(/access token/i);
  });
});

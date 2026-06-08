import { describe, expect, it } from 'vitest';
import { buildAuthorizeUrl, isStateValid, parseRedirectParams } from './oauth';

const base = {
  clientId: 'client-123',
  redirectUri: 'https://abc.chromiumapp.org/',
  codeChallenge: 'CHALLENGE',
  state: 'STATE',
};

describe('buildAuthorizeUrl', () => {
  it('should request read-only Gmail scope with S256 PKCE for Google', () => {
    const url = new URL(buildAuthorizeUrl('google', base));
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('scope')).toContain('gmail.readonly');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBe('CHALLENGE');
    expect(url.searchParams.get('access_type')).toBe('offline');
  });

  it('should request read-only Mail.Read scope for Microsoft', () => {
    const url = new URL(buildAuthorizeUrl('microsoft', base));
    expect(url.origin).toBe('https://login.microsoftonline.com');
    expect(url.searchParams.get('scope')).toContain('Mail.Read');
    expect(url.searchParams.get('scope')).toContain('offline_access');
    expect(url.searchParams.get('access_type')).toBeNull(); // Google-only param
  });

  it('should never request a write/send scope', () => {
    for (const id of ['google', 'microsoft'] as const) {
      const scope = new URL(buildAuthorizeUrl(id, base)).searchParams.get('scope') ?? '';
      expect(scope).not.toMatch(/send|modify|compose|write/i);
    }
  });
});

describe('parseRedirectParams', () => {
  it('should read code & state from the query string', () => {
    const r = parseRedirectParams('https://abc.chromiumapp.org/?code=AUTH&state=STATE');
    expect(r).toEqual({ code: 'AUTH', state: 'STATE' });
  });

  it('should read params from the fragment too', () => {
    const r = parseRedirectParams('https://abc.chromiumapp.org/#code=AUTH&state=ST');
    expect(r.code).toBe('AUTH');
    expect(r.state).toBe('ST');
  });

  it('should surface an error param', () => {
    const r = parseRedirectParams('https://abc.chromiumapp.org/?error=access_denied');
    expect(r.error).toBe('access_denied');
    expect(r.code).toBeUndefined();
  });
});

describe('isStateValid', () => {
  it('should accept a matching state', () => {
    expect(isStateValid('abc', 'abc')).toBe(true);
  });
  it('should reject a mismatched or missing state', () => {
    expect(isStateValid('abc', 'xyz')).toBe(false);
    expect(isStateValid('abc', undefined)).toBe(false);
    expect(isStateValid('abc', '')).toBe(false);
  });
});

import { EMAIL_PROVIDERS, type EmailProviderId } from './providers';

export interface AuthorizeParams {
  readonly clientId: string;
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly state: string;
}

/** Builds the provider authorize URL for an S256 PKCE code flow, read-only scopes. */
export function buildAuthorizeUrl(provider: EmailProviderId, params: AuthorizeParams): string {
  const cfg = EMAIL_PROVIDERS[provider];
  const url = new URL(cfg.authorizeUrl);
  const q = url.searchParams;
  q.set('client_id', params.clientId);
  q.set('redirect_uri', params.redirectUri);
  q.set('response_type', 'code');
  q.set('scope', cfg.scopes.join(' '));
  q.set('code_challenge', params.codeChallenge);
  q.set('code_challenge_method', 'S256');
  q.set('state', params.state);
  if (provider === 'google') {
    // Needed to receive a refresh token for ongoing background scans.
    q.set('access_type', 'offline');
    q.set('prompt', 'consent');
  }
  return url.toString();
}

export interface RedirectResult {
  readonly code?: string;
  readonly state?: string;
  readonly error?: string;
}

/** Extracts code/state/error from the redirect URL returned by the auth flow. */
export function parseRedirectParams(redirectUrl: string): RedirectResult {
  const url = new URL(redirectUrl);
  // Auth servers may use query or fragment; check both.
  const params = new URLSearchParams(url.search);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const pick = (key: string): string | undefined => params.get(key) ?? hash.get(key) ?? undefined;

  const result: RedirectResult = {};
  const error = pick('error');
  const code = pick('code');
  const state = pick('state');
  return {
    ...result,
    ...(error ? { error } : {}),
    ...(code ? { code } : {}),
    ...(state ? { state } : {}),
  };
}

/** Verifies the returned state matches what we sent (CSRF guard). */
export function isStateValid(expected: string, received: string | undefined): boolean {
  return typeof received === 'string' && received.length > 0 && received === expected;
}

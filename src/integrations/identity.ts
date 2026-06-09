import { EMAIL_PROVIDERS, type EmailProviderId } from '../domain/auth/providers';
import { buildAuthorizeUrl, isStateValid, parseRedirectParams } from '../domain/auth/oauth';
import { challengeFromVerifier, createCodeVerifier, createState } from '../domain/auth/pkce';
import type { EmailConnection } from '../storage/connections';

/**
 * Everything the connect flow needs, injected so it is fully testable.
 * Two flows are supported:
 *  - Google  → chrome.identity.getAuthToken (the Chrome-Extension OAuth client).
 *  - Outlook → launchWebAuthFlow + authorization-code + PKCE (Azure SPA client).
 */
export interface IdentityDeps {
  fetchImpl: typeof fetch;
  now: () => Date;
  // Token flow (Google):
  getAuthToken?: () => Promise<string>;
  // Code + PKCE flow (Microsoft):
  clientId?: string;
  redirectUri?: string;
  crypto?: Crypto;
  launchWebAuthFlow?: (authUrl: string) => Promise<string>;
}

export class ConnectError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConnectError';
  }
}

async function exchangeCode(
  provider: EmailProviderId,
  args: { code: string; verifier: string; deps: IdentityDeps },
): Promise<string> {
  const cfg = EMAIL_PROVIDERS[provider];
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: args.code,
    redirect_uri: args.deps.redirectUri ?? '',
    client_id: args.deps.clientId ?? '',
    code_verifier: args.verifier,
  });
  const res = await args.deps.fetchImpl(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) throw new ConnectError('Token exchange failed');
  const json = (await res.json()) as { access_token?: unknown };
  if (typeof json.access_token !== 'string') throw new ConnectError('No access token returned');
  return json.access_token;
}

async function fetchEmail(
  provider: EmailProviderId,
  accessToken: string,
  deps: IdentityDeps,
): Promise<string> {
  const url =
    provider === 'google'
      ? 'https://openidconnect.googleapis.com/v1/userinfo'
      : 'https://graph.microsoft.com/v1.0/me';
  const res = await deps.fetchImpl(url, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new ConnectError('Could not read account email');
  const json = (await res.json()) as {
    email?: unknown;
    mail?: unknown;
    userPrincipalName?: unknown;
  };
  const email = json.email ?? json.mail ?? json.userPrincipalName;
  return typeof email === 'string' ? email : 'connected account';
}

export interface ConnectResult {
  readonly connection: EmailConnection;
  /** Held in memory by the caller to run the immediate scan — never persisted. */
  readonly accessToken: string;
}

/**
 * Runs the full read-only OAuth connect (PKCE code flow) for an email provider.
 * Returns the persistable connection record plus the access token (the token is
 * for the caller's in-memory scan only and is never written to storage).
 */
export async function connectEmail(
  provider: EmailProviderId,
  deps: IdentityDeps,
): Promise<ConnectResult> {
  const cfg = EMAIL_PROVIDERS[provider];
  const accessToken =
    provider === 'google' ? await googleToken(deps) : await microsoftToken(provider, deps);
  const email = await fetchEmail(provider, accessToken, deps);

  return {
    connection: {
      provider,
      email,
      connectedAt: deps.now().toISOString().slice(0, 10),
      scopes: [...cfg.scopes],
    },
    accessToken,
  };
}

/** Google: token comes straight from chrome.identity.getAuthToken. */
async function googleToken(deps: IdentityDeps): Promise<string> {
  if (!deps.getAuthToken) throw new ConnectError('Google sign-in is unavailable');
  return deps.getAuthToken();
}

/** Microsoft: authorization-code + PKCE via launchWebAuthFlow. */
async function microsoftToken(provider: EmailProviderId, deps: IdentityDeps): Promise<string> {
  if (!deps.crypto || !deps.launchWebAuthFlow || !deps.clientId || !deps.redirectUri) {
    throw new ConnectError('OAuth is not configured');
  }
  const verifier = createCodeVerifier(deps.crypto);
  const challenge = await challengeFromVerifier(verifier, deps.crypto);
  const state = createState(deps.crypto);

  const authUrl = buildAuthorizeUrl(provider, {
    clientId: deps.clientId,
    redirectUri: deps.redirectUri,
    codeChallenge: challenge,
    state,
  });

  const redirect = await deps.launchWebAuthFlow(authUrl);
  const parsed = parseRedirectParams(redirect);
  if (parsed.error) throw new ConnectError(`Authorization denied (${parsed.error})`);
  if (!isStateValid(state, parsed.state)) throw new ConnectError('State mismatch — aborted');
  if (!parsed.code) throw new ConnectError('No authorization code returned');

  return exchangeCode(provider, { code: parsed.code, verifier, deps });
}

/** Default deps backed by the real chrome.identity API. */
export function chromeIdentityDeps(provider: EmailProviderId, clientId: string): IdentityDeps {
  // Bind fetch to globalThis — a bare `fetch` reference throws "Illegal invocation".
  const base = { fetchImpl: globalThis.fetch.bind(globalThis), now: () => new Date() };
  if (provider === 'google') {
    return {
      ...base,
      getAuthToken: () =>
        new Promise<string>((resolve, reject) => {
          chrome.identity.getAuthToken({ interactive: true }, (token) => {
            const err = chrome.runtime.lastError;
            if (err || !token) reject(new ConnectError(err?.message ?? 'Google sign-in cancelled'));
            else resolve(token);
          });
        }),
    };
  }
  return {
    ...base,
    clientId,
    redirectUri: chrome.identity.getRedirectURL(),
    crypto: globalThis.crypto,
    launchWebAuthFlow: (url) =>
      new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow({ url, interactive: true }, (redirect) => {
          const err = chrome.runtime.lastError;
          if (err || !redirect) reject(new ConnectError(err?.message ?? 'Cancelled'));
          else resolve(redirect);
        });
      }),
  };
}

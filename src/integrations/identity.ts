import { EMAIL_PROVIDERS, type EmailProviderId } from '../domain/auth/providers';
import { buildAuthorizeUrl, isStateValid, parseRedirectParams } from '../domain/auth/oauth';
import { challengeFromVerifier, createCodeVerifier, createState } from '../domain/auth/pkce';
import type { EmailConnection } from '../storage/connections';

/** Everything the connect flow needs, injected so it is fully testable. */
export interface IdentityDeps {
  clientId: string;
  redirectUri: string;
  /** Launches the interactive auth window and resolves with the redirect URL. */
  launchWebAuthFlow: (authUrl: string) => Promise<string>;
  fetchImpl: typeof fetch;
  crypto: Crypto;
  now: () => Date;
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
    redirect_uri: args.deps.redirectUri,
    client_id: args.deps.clientId,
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

  const accessToken = await exchangeCode(provider, { code: parsed.code, verifier, deps });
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

/** Default deps backed by the real chrome.identity API. */
export function chromeIdentityDeps(_provider: EmailProviderId, clientId: string): IdentityDeps {
  return {
    clientId,
    redirectUri: chrome.identity.getRedirectURL(),
    launchWebAuthFlow: (url) =>
      new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow({ url, interactive: true }, (redirect) => {
          const err = chrome.runtime.lastError;
          if (err || !redirect) reject(new ConnectError(err?.message ?? 'Cancelled'));
          else resolve(redirect);
        });
      }),
    fetchImpl: fetch,
    crypto: globalThis.crypto,
    now: () => new Date(),
  };
}

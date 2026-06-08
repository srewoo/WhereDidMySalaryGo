import type { EmailProviderId } from '../domain/auth/providers';

/**
 * OAuth client IDs are injected at build time (see .env.example). They are
 * public client IDs for a PKCE flow — safe to ship, but absent until configured.
 */
export const OAUTH_CLIENT_IDS: Readonly<Record<EmailProviderId, string>> = {
  google: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
  microsoft: import.meta.env.VITE_MS_CLIENT_ID ?? '',
};

export function isProviderConfigured(provider: EmailProviderId): boolean {
  return OAUTH_CLIENT_IDS[provider].length > 0;
}

/** Read-only email providers for OAuth connect (Google + Microsoft). */

export type EmailProviderId = 'google' | 'microsoft';

export interface EmailAuthProvider {
  readonly id: EmailProviderId;
  readonly label: string;
  readonly authorizeUrl: string;
  readonly tokenUrl: string;
  /** Read-only scopes — we never request write/send access (PRD §12). */
  readonly scopes: readonly string[];
}

export const EMAIL_PROVIDERS: Readonly<Record<EmailProviderId, EmailAuthProvider>> = {
  google: {
    id: 'google',
    label: 'Google',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['https://www.googleapis.com/auth/gmail.readonly', 'openid', 'email'],
  },
  microsoft: {
    id: 'microsoft',
    label: 'Microsoft',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: ['https://graph.microsoft.com/Mail.Read', 'offline_access', 'openid', 'email'],
  },
};

export const EMAIL_PROVIDER_IDS = Object.keys(EMAIL_PROVIDERS) as EmailProviderId[];

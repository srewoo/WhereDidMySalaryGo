import {
  EMAIL_PROVIDERS,
  EMAIL_PROVIDER_IDS,
  type EmailProviderId,
} from '../domain/auth/providers';
import type { ReactNode } from 'react';
import type { EmailConnection } from '../storage/connections';
import { Card, SectionTitle } from './atoms';
import { GoogleG, MicrosoftLogo } from './BrandGlyphs';

const PROVIDER_GLYPH: Record<EmailProviderId, ReactNode> = {
  google: <GoogleG size={18} />,
  microsoft: <MicrosoftLogo size={16} />,
};

export function ConnectAccounts({
  connections,
  configured,
  busy,
  error,
  onConnect,
  onDisconnect,
  onRescan,
  canRescan = () => false,
  lastScanned = null,
  truncated = false,
}: {
  connections: readonly EmailConnection[];
  configured: (provider: EmailProviderId) => boolean;
  busy: EmailProviderId | null;
  error: string | null;
  onConnect: (provider: EmailProviderId) => void;
  onDisconnect: (provider: EmailProviderId) => void;
  onRescan?: (provider: EmailProviderId) => void;
  canRescan?: (provider: EmailProviderId) => boolean;
  lastScanned?: string | null;
  truncated?: boolean;
}) {
  return (
    <div>
      <SectionTitle>Connected inboxes</SectionTitle>
      <Card className="!py-1.5">
        {EMAIL_PROVIDER_IDS.map((id, i) => {
          const conn = connections.find((c) => c.provider === id);
          const isConfigured = configured(id);
          return (
            <div
              key={id}
              className={`flex items-center gap-3 border-line py-3 ${i > 0 ? 'border-t' : ''}`}
            >
              <div className="grid h-9 w-9 place-items-center rounded-[10px] bg-line">
                {PROVIDER_GLYPH[id]}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold">{EMAIL_PROVIDERS[id].label}</div>
                <div className="truncate text-[11.5px] text-ink-faint">
                  {conn ? conn.email : 'Read-only · last 366 days'}
                </div>
              </div>
              {conn ? (
                <div className="flex items-center gap-2">
                  {onRescan && canRescan(id) && (
                    <button
                      type="button"
                      onClick={() => onRescan(id)}
                      disabled={busy === id}
                      className="rounded-lg border border-line-strong bg-white px-3 py-1.5 text-[12px] font-semibold text-ink disabled:opacity-40"
                    >
                      {busy === id ? 'Scanning…' : 'Re-scan'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDisconnect(id)}
                    className="rounded-lg bg-danger-wash px-3 py-1.5 text-[12px] font-semibold text-danger"
                  >
                    Disconnect
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!isConfigured || busy === id}
                  onClick={() => onConnect(id)}
                  title={isConfigured ? undefined : 'OAuth client ID not configured'}
                  className="rounded-lg bg-ink px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
                >
                  {busy === id ? 'Connecting…' : 'Connect'}
                </button>
              )}
            </div>
          );
        })}
      </Card>
      {error && <p className="mt-1.5 px-1 text-[11px] font-medium text-danger">{error}</p>}
      {lastScanned && (
        <p className="mt-1.5 px-1 text-[11px] text-ink-faint">Last scanned {lastScanned}</p>
      )}
      {truncated && (
        <p className="mt-1 px-1 text-[11px] font-medium text-[#b9740a]">
          ⚠ Large inbox — only the most recent emails were scanned.
        </p>
      )}
      <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-ink-faint">
        🔒 Read-only access. We never send, modify, or store the contents of your email.
      </p>
    </div>
  );
}

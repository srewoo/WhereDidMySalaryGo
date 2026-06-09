import type { ReactNode } from 'react';
import {
  EMAIL_PROVIDERS,
  EMAIL_PROVIDER_IDS,
  type EmailProviderId,
} from '../domain/auth/providers';
import { GoogleG, MicrosoftLogo } from '../ui/BrandGlyphs';

const FEATURES = [
  { icon: '🔁', text: 'Auto-detect every subscription' },
  { icon: '👻', text: 'Surface forgotten & duplicate services' },
  { icon: '📊', text: 'See salary vs spending instantly' },
];

const PROVIDER_GLYPH: Record<EmailProviderId, ReactNode> = {
  google: <GoogleG />,
  microsoft: <MicrosoftLogo />,
};

/** First-run screen. Shown until an inbox is connected (or demo mode is enabled). */
export function WelcomeScreen({
  configured,
  busy,
  error,
  onConnect,
  onExploreDemo,
}: {
  configured: (provider: EmailProviderId) => boolean;
  busy: EmailProviderId | null;
  error: string | null;
  onConnect: (provider: EmailProviderId) => void;
  onExploreDemo: () => void;
}) {
  const anyConfigured = EMAIL_PROVIDER_IDS.some((id) => configured(id));
  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0b1220] via-[#0f1a2e] to-[#12243a] text-white">
      <div className="flex-1 px-6 pt-10">
        <div className="mb-6 grid h-[70px] w-[70px] place-items-center rounded-[20px] bg-gradient-to-br from-brand to-brand-deep text-[34px] shadow-[0_18px_36px_-12px_rgba(22,199,132,0.7)]">
          💸
        </div>
        <h1 className="text-[28px] font-extrabold leading-[1.12] tracking-tight">
          Find where your <span className="text-brand">money is leaking</span> before payday.
        </h1>
        <p className="mt-3.5 text-[14px] leading-relaxed text-[#9fb0c9]">
          Connect your inbox once. We read receipts &amp; invoices — never send or change a thing.
        </p>
        <div className="mt-7 flex flex-col gap-3.5">
          {FEATURES.map((f) => (
            <div key={f.text} className="flex items-center gap-3 text-[13.5px] text-[#d6e0ef]">
              <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-brand/15 text-[15px] text-brand">
                {f.icon}
              </span>
              {f.text}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2.5 bg-black/20 px-6 pb-7 pt-5">
        {error && (
          <p className="rounded-lg bg-danger/15 px-3 py-2 text-center text-[12px] font-medium text-[#ffb3bd]">
            {error}
          </p>
        )}
        {EMAIL_PROVIDER_IDS.map((id) => {
          const isConfigured = configured(id);
          return (
            <button
              key={id}
              type="button"
              disabled={!isConfigured || busy === id}
              onClick={() => onConnect(id)}
              aria-disabled={!isConfigured}
              className={`flex w-full items-center justify-center gap-2.5 rounded-xl py-3 text-[14px] font-bold disabled:opacity-50 ${
                id === 'google' ? 'bg-white text-[#1f2733]' : 'border border-white/12 bg-[#1f2733] text-white'
              }`}
            >
              {PROVIDER_GLYPH[id]}
              {busy === id ? 'Connecting…' : `Continue with ${EMAIL_PROVIDERS[id].label}`}
            </button>
          );
        })}
        {!anyConfigured && (
          <p className="text-center text-[11px] text-[#8595ad]">
            Email connect isn't set up in this build — explore sample data to look around.
          </p>
        )}
        <button
          type="button"
          onClick={onExploreDemo}
          className="mt-1 w-full rounded-xl py-2.5 text-[13px] font-semibold text-[#a7b6cd] underline-offset-2 hover:text-white hover:underline"
        >
          Explore with sample data
        </button>
        <p className="mt-1 text-center text-[11px] leading-relaxed text-[#8595ad]">
          🔒 Read-only · last 30 days (up to 366) · never stores passwords or sends email.
          <br />
          By continuing you agree to the{' '}
          <a href="privacy-policy.html" target="_blank" rel="noreferrer" className="underline">
            Privacy Policy
          </a>
          .
        </p>
      </div>
    </div>
  );
}

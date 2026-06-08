import { useMemo, useState } from 'react';
import {
  PROVIDERS,
  PROVIDER_IDS,
  isModelAllowedForPlan,
  modelsForPlan,
  type LlmProviderId,
} from '../domain/llm/providers';
import { maskApiKey, validateApiKey } from '../domain/llm/validateKey';
import { createLlmClient, type LlmClient } from '../domain/llm/client';
import { SCAN_DAY_PRESETS } from '../domain/scan/scanWindow';
import type { Settings } from '../storage/settings';
import { Card, SectionTitle } from '../ui/atoms';

export type ClientFactory = (provider: LlmProviderId, apiKey: string, model: string) => LlmClient;

type VerifyState =
  | { status: 'idle' }
  | { status: 'verifying' }
  | { status: 'ok' }
  | { status: 'fail'; reason: string };

const PROVIDER_EMOJI: Record<LlmProviderId, string> = {
  openai: '🟢',
  google: '🔷',
  anthropic: '✳️',
};

export function SettingsScreen({
  settings,
  onSave,
  clientFactory = createLlmClient,
}: {
  settings: Settings;
  onSave: (patch: Partial<Settings>) => void;
  clientFactory?: ClientFactory;
}) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [keyTouched, setKeyTouched] = useState(false);
  const [verify, setVerify] = useState<VerifyState>({ status: 'idle' });

  const isPremium = draft.plan === 'premium';
  const allowedModels = useMemo(
    () => modelsForPlan(draft.aiProvider, isPremium),
    [draft.aiProvider, isPremium],
  );
  const keyResult = validateApiKey(draft.aiProvider, draft.apiKey);

  function patch(next: Partial<Settings>) {
    setVerify({ status: 'idle' }); // any edit invalidates a prior verification
    setDraft((d) => {
      const merged = { ...d, ...next };
      // Keep model valid for the selected provider + plan.
      if (!isModelAllowedForPlan(merged.aiProvider, merged.aiModel, merged.plan === 'premium')) {
        const fallback = modelsForPlan(merged.aiProvider, merged.plan === 'premium')[0];
        if (fallback) merged.aiModel = fallback.id;
      }
      return merged;
    });
  }

  async function handleVerify() {
    setVerify({ status: 'verifying' });
    const client = clientFactory(draft.aiProvider, draft.apiKey.trim(), draft.aiModel);
    const result = await client.verifyKey();
    setVerify(result.ok ? { status: 'ok' } : { status: 'fail', reason: result.reason ?? 'Failed' });
  }

  return (
    <div className="space-y-3.5">
      <Card className="!border-violet/20 !bg-violet-wash">
        <div className="flex items-start gap-2.5">
          <span className="text-[17px]">🔑</span>
          <p className="text-[12.5px] leading-relaxed text-[#3b2f8f]">
            AI insights run on <b>your own key</b>. It's stored on-device and calls the provider
            directly — we never see it. You only pay your provider.
          </p>
        </div>
      </Card>

      <div>
        <SectionTitle>1 · Choose provider</SectionTitle>
        <div className="grid grid-cols-3 gap-2.5">
          {PROVIDER_IDS.map((id) => {
            const on = draft.aiProvider === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => patch({ aiProvider: id })}
                aria-pressed={on}
                className={`relative rounded-[13px] border-[1.5px] bg-white p-3 text-center transition ${
                  on
                    ? 'border-violet bg-violet-wash ring-[3px] ring-violet/15'
                    : 'border-line-strong'
                }`}
              >
                <div className="text-[22px] leading-none">{PROVIDER_EMOJI[id]}</div>
                <div className="mt-1.5 text-[11.5px] font-bold">{PROVIDERS[id].label}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <SectionTitle>2 · Model</SectionTitle>
        <div className="space-y-2.5">
          {PROVIDERS[draft.aiProvider].models.map((model) => {
            const locked = !allowedModels.some((m) => m.id === model.id);
            const on = draft.aiModel === model.id;
            return (
              <button
                key={model.id}
                type="button"
                disabled={locked}
                onClick={() => patch({ aiModel: model.id })}
                aria-pressed={on}
                className={`flex w-full items-center gap-3 rounded-xl border-[1.5px] p-3 text-left transition ${
                  on ? 'border-violet bg-violet-wash' : 'border-line-strong'
                } ${locked ? 'opacity-50' : ''}`}
              >
                <span
                  className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-2 ${
                    on ? 'border-violet' : 'border-line-strong'
                  }`}
                >
                  {on && <span className="h-2 w-2 rounded-full bg-violet" />}
                </span>
                <span className="flex-1">
                  <span className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                    {model.label}
                    {locked && (
                      <span className="text-[10px] font-bold text-violet">🔒 Premium</span>
                    )}
                  </span>
                  <span className="text-[11px] text-ink-faint">{model.note}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <SectionTitle>3 · API key</SectionTitle>
        <div
          className={`flex items-center gap-2 rounded-xl border-[1.5px] bg-[#fbfcfe] px-3 py-2.5 ${
            keyTouched && !keyResult.valid ? 'border-danger' : 'border-line-strong'
          }`}
        >
          <span className="text-[14px]">🔒</span>
          <input
            type="password"
            value={draft.apiKey}
            placeholder={PROVIDERS[draft.aiProvider].keyHint}
            onChange={(e) => {
              setKeyTouched(true);
              patch({ apiKey: e.target.value });
            }}
            aria-label="API key"
            aria-invalid={keyTouched && !keyResult.valid}
            className="flex-1 bg-transparent font-mono text-[13px] tracking-wide outline-none"
          />
          {draft.apiKey && keyResult.valid && (
            <span className="rounded-full bg-brand-wash px-2 py-0.5 text-[11px] font-bold text-brand-deep">
              ✓ Valid
            </span>
          )}
        </div>
        {keyTouched && !keyResult.valid && (
          <p className="mt-1.5 text-[11px] font-medium text-danger">{keyResult.reason}</p>
        )}
        {draft.apiKey && keyResult.valid && (
          <p className="mt-1.5 text-[11px] text-ink-faint">Stored as {maskApiKey(draft.apiKey)}</p>
        )}

        <div className="mt-2 flex items-center gap-2.5">
          <button
            type="button"
            disabled={!keyResult.valid || verify.status === 'verifying'}
            onClick={() => void handleVerify()}
            className="rounded-lg border border-line-strong bg-white px-3 py-1.5 text-[12px] font-semibold text-ink disabled:opacity-40"
          >
            {verify.status === 'verifying' ? 'Verifying…' : 'Verify key'}
          </button>
          {verify.status === 'ok' && (
            <span className="text-[12px] font-bold text-brand-deep">✓ Key works</span>
          )}
          {verify.status === 'fail' && (
            <span className="text-[12px] font-medium text-danger">{verify.reason}</span>
          )}
          <a
            href={PROVIDERS[draft.aiProvider].consoleUrl}
            target="_blank"
            rel="noreferrer"
            className="ml-auto text-[11px] font-semibold text-violet"
          >
            Get a key ↗
          </a>
        </div>
      </div>

      <div>
        <SectionTitle>Email scan window</SectionTitle>
        <Card>
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[13px] font-semibold">How far back to scan</span>
            <span className="rounded-full bg-brandblue-wash px-2 py-0.5 text-[11px] font-bold text-brandblue">
              {draft.scanDays} days
            </span>
          </div>
          <div className="flex rounded-[10px] bg-line p-[3px]">
            {SCAN_DAY_PRESETS.map((preset) => {
              const on = draft.scanDays === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => patch({ scanDays: preset })}
                  className={`flex-1 rounded-lg py-1.5 text-[11.5px] font-semibold transition ${
                    on ? 'bg-white text-ink shadow-sm' : 'text-ink-soft'
                  }`}
                >
                  {preset} days
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-ink-faint">
            📅 We only ever read mail from the last <b>366 days</b> — enough to catch yearly
            renewals & price changes. Older mail is never touched.
          </p>
        </Card>
      </div>

      <PlanToggle plan={draft.plan} onToggle={(plan) => patch({ plan })} />

      <button
        type="button"
        disabled={!keyResult.valid}
        onClick={() => onSave(draft)}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-brand to-brand-deep py-3.5 text-[14px] font-bold text-white shadow-[0_10px_22px_-8px_rgba(15,163,107,0.7)] disabled:opacity-40"
      >
        Save &amp; re-scan
      </button>
    </div>
  );
}

function PlanToggle({
  plan,
  onToggle,
}: {
  plan: Settings['plan'];
  onToggle: (plan: Settings['plan']) => void;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between">
        <div>
          <b className="text-[13px]">Plan</b>
          <div className="text-[11px] text-ink-faint">
            Premium unlocks all models &amp; weekly reports
          </div>
        </div>
        <div className="flex rounded-[10px] bg-line p-[3px]">
          {(['free', 'premium'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onToggle(p)}
              className={`rounded-lg px-3 py-1.5 text-[11.5px] font-semibold capitalize transition ${
                plan === p ? 'bg-white text-ink shadow-sm' : 'text-ink-soft'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}

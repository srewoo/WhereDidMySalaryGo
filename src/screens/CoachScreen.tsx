import { useEffect, useMemo, useState } from 'react';
import { analyzeLeaks } from '../domain/money/analyze';
import { findModel, type LlmProviderId } from '../domain/llm/providers';
import { createLlmClient, type LlmClient } from '../domain/llm/client';
import { LlmError } from '../domain/llm/transport';
import { answerQuestion, generateInsights, type FinancialContext } from '../domain/coach/insights';
import type { AppData } from '../data/appData';
import { EmptyState } from '../ui/EmptyState';

const SUGGESTIONS = [
  'Where can I cut ₹5,000?',
  'My most wasteful subscription?',
  'What should I cancel first?',
];

const SAMPLE_INSIGHTS = [
  'Add your API key in Settings to get live, personalised coaching from your own spending.',
  'Your coach reads your scanned receipts — subscriptions, categories, and savings rate — to suggest where to cut.',
  'Tip: a forgotten or duplicate subscription is usually the fastest rupee to save.',
];

type State =
  | { status: 'sample' }
  | { status: 'loading' }
  | { status: 'live'; insights: string[] }
  | { status: 'error'; reason: string };

export type ClientFactory = (provider: LlmProviderId, apiKey: string, model: string) => LlmClient;

/** Turns a coach failure into a short, honest reason (no trailing period). */
function coachErrorReason(err: unknown): string {
  if (err instanceof LlmError) {
    switch (err.kind) {
      case 'auth':
        return 'Your API key was rejected — check it in Settings';
      case 'rate_limit':
        return 'Your provider is rate limiting — try again shortly';
      case 'timeout':
        return 'Your provider took too long to respond';
      case 'network':
        return 'Could not reach your provider';
      default:
        return 'Your provider returned an unexpected response';
    }
  }
  return 'No insights came back from your provider';
}

/** Builds the coach's grounding context from the REAL scanned data. */
function buildContext(data: AppData, now: Date): FinancialContext {
  const leaks = analyzeLeaks(data.subscriptions, now);
  const topCategory = [...data.categories].sort((a, b) => b.amount - a.amount)[0];
  const saved = data.income - data.spend - data.subscriptionsSpend;
  return {
    subscriptionCount: data.subscriptions.length,
    monthlySubscriptionCost: data.subscriptionsSpend,
    potentialAnnualSavings: leaks.potentialAnnualSavings,
    savingsRatePct: data.income > 0 ? Math.round((saved / data.income) * 100) : 0,
    topCategory: topCategory?.category ?? 'overall spending',
    topCategoryDeltaRatio: topCategory?.deltaRatio ?? 0,
    currency: data.currency,
  };
}

export function CoachScreen({
  data,
  now,
  provider,
  model,
  apiKey,
  hasData = true,
  onOpenSettings,
  clientFactory = createLlmClient,
}: {
  /** The user's real scanned data (or demo data in demo mode). */
  data: AppData;
  now: Date;
  provider: LlmProviderId;
  model: string;
  apiKey: string;
  hasData?: boolean;
  onOpenSettings?: () => void;
  clientFactory?: ClientFactory;
}) {
  const [state, setState] = useState<State>({ status: apiKey ? 'loading' : 'sample' });
  const [thread, setThread] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState(false);
  const modelLabel = findModel(provider, model)?.label ?? model;
  const canAsk = Boolean(apiKey);

  // Stable signature of the scanned data — `data`/`now` are fresh references on
  // every render, so we key the context (and thus the insight effect) off the
  // actual values to avoid re-calling the LLM on every render.
  const ctxKey = [
    data.income,
    data.spend,
    data.subscriptionsSpend,
    data.currency,
    data.subscriptions.length,
    data.categories.map((c) => `${c.category}:${c.amount}`).join(','),
    now.toISOString().slice(0, 10),
  ].join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild only when ctxKey changes
  const ctx = useMemo(() => buildContext(data, now), [ctxKey]);

  function ask(question: string): void {
    const q = question.trim();
    if (!q || !canAsk || asking) return;
    setThread((t) => [...t, { role: 'user', text: q }]);
    setDraft('');
    setAsking(true);
    answerQuestion(clientFactory(provider, apiKey, model), ctx, q)
      .then((answer) => setThread((t) => [...t, { role: 'assistant', text: answer }]))
      .catch((err: unknown) =>
        setThread((t) => [...t, { role: 'assistant', text: `${coachErrorReason(err)}.` }]),
      )
      .finally(() => setAsking(false));
  }

  useEffect(() => {
    if (!apiKey || !hasData) {
      setState({ status: 'sample' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    const client = clientFactory(provider, apiKey, model);
    generateInsights(client, ctx)
      .then((insights) => {
        if (!cancelled) setState({ status: 'live', insights });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ status: 'error', reason: coachErrorReason(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [ctx, provider, model, apiKey, hasData, clientFactory]);

  if (!hasData) {
    return (
      <EmptyState
        icon="🤖"
        title="Your coach is warming up"
        body="Connect an inbox and add your AI key — then I'll tell you exactly where your salary went."
        action={
          onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-xl bg-gradient-to-br from-violet to-[#4834d4] px-4 py-2.5 text-[13px] font-bold text-white"
            >
              Open Settings to add your key
            </button>
          )
        }
      />
    );
  }

  const insights = state.status === 'live' ? state.insights : SAMPLE_INSIGHTS;

  return (
    <div className="flex h-full flex-col">
      <section className="rounded-2xl bg-gradient-to-br from-violet to-[#4834d4] p-4 text-white">
        <div className="flex items-center gap-2.5">
          <div className="grid h-[42px] w-[42px] place-items-center rounded-xl bg-white/20 text-[20px]">
            🤖
          </div>
          <div>
            <b className="text-[15px]">Money Coach</b>
            <div className="text-[12px] text-[#d6cffb]">
              {modelLabel}
              {state.status === 'live' && ' · live'} · your key
            </div>
          </div>
        </div>
      </section>

      {state.status === 'sample' && (
        <div className="mt-3 rounded-xl border border-warn/30 bg-warn-wash p-3 text-[12.5px] text-[#7a4d00]">
          Add your API key in <b>Settings</b> to turn on live AI insights. Showing a sample below.
        </div>
      )}
      {state.status === 'error' && (
        <div className="mt-3 rounded-xl border border-danger/30 bg-danger-wash p-3 text-[12.5px] text-danger">
          {state.reason}. Showing a sample below.
        </div>
      )}

      <div
        className="no-scrollbar mt-3 flex-1 space-y-3 overflow-y-auto"
        aria-busy={state.status === 'loading' || asking}
      >
        {state.status === 'loading' ? (
          <>
            <SkeletonBubble />
            <SkeletonBubble />
            <SkeletonBubble />
          </>
        ) : (
          insights.map((text) => (
            <p
              key={text}
              className="rounded-2xl rounded-tl-[5px] border border-line bg-white p-3.5 text-[13.5px] leading-relaxed shadow-[0_4px_16px_-6px_rgba(13,22,45,0.18)]"
            >
              {text}
            </p>
          ))
        )}

        {thread.map((m, i) =>
          m.role === 'user' ? (
            <p
              key={`u${i}`}
              className="ml-auto max-w-[85%] rounded-2xl rounded-tr-[5px] bg-violet px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white"
            >
              {m.text}
            </p>
          ) : (
            <p
              key={`a${i}`}
              className="max-w-[90%] rounded-2xl rounded-tl-[5px] border border-line bg-white p-3.5 text-[13.5px] leading-relaxed shadow-[0_4px_16px_-6px_rgba(13,22,45,0.18)]"
            >
              {m.text}
            </p>
          ),
        )}
        {asking && <SkeletonBubble />}
      </div>

      <div className="mt-3">
        <div className="mb-2 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ask(s)}
              disabled={!canAsk || asking}
              className="rounded-full border border-violet/20 bg-violet-wash px-3 py-2 text-[12px] font-semibold text-violet transition hover:bg-violet/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(draft);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!canAsk || asking}
            aria-label="Ask the money coach"
            placeholder={canAsk ? 'Ask me anything…' : 'Add your API key in Settings to ask'}
            className="min-w-0 flex-1 rounded-full border border-line bg-white px-4 py-2.5 text-[13px] outline-none placeholder:text-ink-faint focus:border-violet disabled:bg-line/40"
          />
          <button
            type="submit"
            disabled={!canAsk || asking || draft.trim().length === 0}
            aria-label="Send question"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet to-[#4834d4] text-[16px] text-white disabled:opacity-40"
          >
            ↑
          </button>
        </form>
      </div>
    </div>
  );
}

function SkeletonBubble() {
  return <div className="h-16 animate-pulse rounded-2xl rounded-tl-[5px] bg-line" />;
}

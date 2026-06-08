import { useEffect, useState } from 'react';
import { analyzeLeaks } from '../domain/money/analyze';
import { totalMonthlyCost } from '../domain/money/subscriptions';
import { findModel, type LlmProviderId } from '../domain/llm/providers';
import { createLlmClient, type LlmClient } from '../domain/llm/client';
import { generateInsights, type FinancialContext } from '../domain/coach/insights';
import { DEMO_NOW, MONTHLY_INCOME, MONTHLY_SPEND, MOCK_SUBSCRIPTIONS } from '../data/mock';
import { EmptyState } from '../ui/EmptyState';

const SUGGESTIONS = [
  'Where can I cut ₹5,000?',
  'My most wasteful subscription?',
  'Compare June vs May',
];

const SAMPLE_INSIGHTS = [
  'You spent 34% more on food delivery this month — about ₹4,700 above your usual.',
  `You're paying for ${MOCK_SUBSCRIPTIONS.length} subscriptions — trimming unused ones frees up real cash.`,
  'Your savings rate hit 28%, up from 25% in May. 🎉',
];

type State =
  | { status: 'sample' }
  | { status: 'loading' }
  | { status: 'live'; insights: string[] }
  | { status: 'error'; reason: string };

export type ClientFactory = (provider: LlmProviderId, apiKey: string, model: string) => LlmClient;

function buildContext(): FinancialContext {
  const report = analyzeLeaks(MOCK_SUBSCRIPTIONS, DEMO_NOW);
  return {
    subscriptionCount: MOCK_SUBSCRIPTIONS.length,
    monthlySubscriptionCost: Math.round(totalMonthlyCost(MOCK_SUBSCRIPTIONS)),
    potentialAnnualSavings: report.potentialAnnualSavings,
    savingsRatePct: Math.round(((MONTHLY_INCOME - MONTHLY_SPEND) / MONTHLY_INCOME) * 100),
    topCategory: 'Food',
    topCategoryDeltaRatio: 0.34,
    currency: 'INR',
  };
}

export function CoachScreen({
  provider,
  model,
  apiKey,
  hasData = true,
  onOpenSettings,
  clientFactory = createLlmClient,
}: {
  provider: LlmProviderId;
  model: string;
  apiKey: string;
  hasData?: boolean;
  onOpenSettings?: () => void;
  clientFactory?: ClientFactory;
}) {
  const [state, setState] = useState<State>({ status: apiKey ? 'loading' : 'sample' });
  const modelLabel = findModel(provider, model)?.label ?? model;

  useEffect(() => {
    if (!apiKey || !hasData) {
      setState({ status: 'sample' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    const client = clientFactory(provider, apiKey, model);
    generateInsights(client, buildContext())
      .then((insights) => {
        if (!cancelled) setState({ status: 'live', insights });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', reason: 'Could not reach your provider' });
      });
    return () => {
      cancelled = true;
    };
  }, [provider, model, apiKey, hasData, clientFactory]);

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
  const subsMonthly = Math.round(totalMonthlyCost(MOCK_SUBSCRIPTIONS));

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

      <div className="mt-3 flex-1 space-y-3" aria-busy={state.status === 'loading'}>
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
      </div>

      <div className="mt-3">
        <div className="mb-2 text-[11.5px] font-semibold text-ink-faint">
          {subsMonthly > 0 ? 'Ask me anything' : ''}
        </div>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <span
              key={s}
              className="rounded-full border border-violet/20 bg-violet-wash px-3 py-2 text-[12px] font-semibold text-violet"
            >
              {s}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function SkeletonBubble() {
  return <div className="h-16 animate-pulse rounded-2xl rounded-tl-[5px] bg-line" />;
}

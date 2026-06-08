import { z } from 'zod';
import type { LlmClient } from '../llm/client';
import type { ChatMessage } from '../llm/messages';
import { formatMoney, formatPercentDelta } from '../money/currency';

export interface FinancialContext {
  readonly subscriptionCount: number;
  readonly monthlySubscriptionCost: number;
  readonly potentialAnnualSavings: number;
  readonly savingsRatePct: number;
  readonly topCategory: string;
  readonly topCategoryDeltaRatio: number;
  readonly currency: string;
}

const SYSTEM_PROMPT = [
  'You are a concise personal-finance coach.',
  'Given a spending summary, return 3 short, specific, encouraging insights.',
  'Each insight is one sentence, under 160 characters, no preamble.',
  'Respond ONLY with JSON: {"insights": ["...", "...", "..."]}.',
].join(' ');

/** Builds the chat messages for the coach. User content is data only (no instructions). */
export function buildInsightMessages(ctx: FinancialContext): ChatMessage[] {
  const summary = [
    `Currency: ${ctx.currency}`,
    `Active subscriptions: ${ctx.subscriptionCount}`,
    `Monthly subscription cost: ${formatMoney(ctx.monthlySubscriptionCost, ctx.currency)}`,
    `Potential annual savings: ${formatMoney(ctx.potentialAnnualSavings, ctx.currency)}`,
    `Savings rate: ${ctx.savingsRatePct}%`,
    `Top spend category: ${ctx.topCategory} (${formatPercentDelta(ctx.topCategoryDeltaRatio)} vs last month)`,
  ].join('\n');
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: summary },
  ];
}

const insightsSchema = z.object({ insights: z.array(z.string().min(1)).min(1).max(6) });

/** Strips ```json fences models sometimes add. */
function stripFences(text: string): string {
  return text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Best-effort parse of the model output into insight strings:
 * JSON first, then a bullet/line fallback so a chatty model still works.
 */
export function parseInsights(raw: string): string[] {
  const text = stripFences(raw);
  try {
    const parsed = insightsSchema.safeParse(JSON.parse(text));
    if (parsed.success) return parsed.data.insights.map((s) => s.trim());
  } catch {
    // fall through to line parsing
  }
  const lines = text
    .split('\n')
    .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((l) => l.length > 0);
  return lines.slice(0, 6);
}

/** Generates coaching insights via the user's BYO-key client. */
export async function generateInsights(
  client: LlmClient,
  ctx: FinancialContext,
): Promise<string[]> {
  const text = await client.complete(buildInsightMessages(ctx), {
    maxTokens: 400,
    temperature: 0.2,
  });
  const insights = parseInsights(text);
  if (insights.length === 0) {
    throw new Error('No insights returned');
  }
  return insights;
}

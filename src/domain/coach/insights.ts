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

/** Renders the financial context as a compact, data-only summary block. */
function summarize(ctx: FinancialContext): string {
  return [
    `Currency: ${ctx.currency}`,
    `Active subscriptions: ${ctx.subscriptionCount}`,
    `Monthly subscription cost: ${formatMoney(ctx.monthlySubscriptionCost, ctx.currency)}`,
    `Potential annual savings: ${formatMoney(ctx.potentialAnnualSavings, ctx.currency)}`,
    `Savings rate: ${ctx.savingsRatePct}%`,
    `Top spend category: ${ctx.topCategory} (${formatPercentDelta(ctx.topCategoryDeltaRatio)} vs last month)`,
  ].join('\n');
}

/** Builds the chat messages for the coach. User content is data only (no instructions). */
export function buildInsightMessages(ctx: FinancialContext): ChatMessage[] {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: summarize(ctx) },
  ];
}

const ANSWER_SYSTEM = [
  'You are a concise, encouraging personal-finance coach.',
  'Answer the user question using ONLY the spending summary provided — never invent numbers.',
  'If the summary lacks the data, say so briefly and suggest what to check.',
  'Reply in plain text, 1–3 short sentences, no preamble.',
].join(' ');

/** Builds messages for a free-form coach question grounded in the user's data. */
export function buildAnswerMessages(ctx: FinancialContext, question: string): ChatMessage[] {
  return [
    { role: 'system', content: ANSWER_SYSTEM },
    {
      role: 'user',
      content: `My spending summary:\n${summarize(ctx)}\n\nQuestion: ${question.trim()}`,
    },
  ];
}

/** Answers a single coach question via the user's BYO-key client. */
export async function answerQuestion(
  client: LlmClient,
  ctx: FinancialContext,
  question: string,
): Promise<string> {
  // Generous budget so reasoning models can think before the short answer.
  const text = await client.complete(buildAnswerMessages(ctx, question), {
    maxTokens: 2000,
    temperature: 0.3,
  });
  const answer = text.trim();
  if (!answer) throw new Error('No answer returned');
  return answer;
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
    // Generous budget: reasoning models (e.g. gpt-5-mini) spend tokens thinking
    // BEFORE emitting the JSON. With a tight cap the whole budget is consumed by
    // reasoning and `content` comes back empty — which surfaced as a misleading
    // "could not reach your provider" fallback. The reply itself is tiny.
    maxTokens: 2000,
    temperature: 0.2,
  });
  const insights = parseInsights(text);
  if (insights.length === 0) {
    throw new Error('No insights returned');
  }
  return insights;
}

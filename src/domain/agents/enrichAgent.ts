import { z } from 'zod';
import type { LlmClient } from '../llm/client';
import { isBankSender } from './merchantAgent';
import type { CandidateEmail, ExtractedTransaction } from './types';

/**
 * Optional Merchant-agent enhancement (Agent 2).
 * For emails the deterministic parser couldn't read, ask the user's BYO-key
 * LLM to extract merchant + amount. Date and kind come from the original email,
 * never the model. Skipped entirely when no key/enricher is supplied.
 */

export type Enricher = (candidates: readonly CandidateEmail[]) => Promise<ExtractedTransaction[]>;

const SYSTEM = [
  'You extract transaction details from bank/receipt/invoice emails.',
  'For each email, return merchant and the single real amount moved.',
  'Set "kind" to "income" for money RECEIVED (salary, account credited) or',
  '"expense" for money PAID/spent/debited.',
  'Skip emails that are not a real transaction (promos, refunds, cashback, OTPs).',
  'Respond ONLY with JSON: {"items":[{"emailId":"..","merchant":"..","amount":123.45,"currency":"INR","kind":"expense"}]}.',
].join(' ');

const itemSchema = z.object({
  emailId: z.string().min(1),
  merchant: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().min(3).max(3).default('INR'),
  // Optional — when the model labels it, it overrides the keyword-derived kind
  // (the model reads the email body, so it disambiguates salary vs refund).
  kind: z.enum(['income', 'expense']).optional(),
});
const responseSchema = z.object({ items: z.array(itemSchema) });

function stripFences(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

const DEFAULT_BATCH = 10;
/** Run a few batches at once instead of strictly one-after-another. */
const BATCH_CONCURRENCY = 4;
/**
 * Per-email text sent to the model. `snippet` now carries the full decoded body
 * (up to 20k chars); sending many full bodies in one prompt blows the token
 * limit and the batch silently fails (falling back to the weaker regex). The
 * charged amount lives near the top, so a bounded excerpt is enough.
 */
const LLM_SNIPPET_CHARS = 1500;

export function createLlmEnricher(client: LlmClient, batchSize = DEFAULT_BATCH): Enricher {
  return async (candidates) => {
    const byId = new Map(candidates.map((c) => [c.id, c]));

    // Slice the candidates into independent batches up front.
    const batches: CandidateEmail[][] = [];
    for (let i = 0; i < candidates.length; i += batchSize) {
      batches.push(candidates.slice(i, i + batchSize));
    }

    // Each batch resolves to its own transactions; a failed/garbage batch
    // resolves to [] so it never aborts the scan or blocks the others.
    async function runBatch(batch: CandidateEmail[]): Promise<ExtractedTransaction[]> {
      const payload = batch.map((c) => ({
        emailId: c.id,
        from: c.from,
        subject: c.subject,
        snippet: c.snippet.slice(0, LLM_SNIPPET_CHARS),
      }));
      let text: string;
      try {
        text = await client.complete(
          [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: JSON.stringify(payload) },
          ],
          // Generous budget: reasoning models (e.g. gpt-5-mini) spend tokens
          // thinking before emitting the JSON.
          { maxTokens: 2000, temperature: 0 },
        );
      } catch {
        return [];
      }

      let json: unknown;
      try {
        json = JSON.parse(stripFences(text) || '{}');
      } catch {
        return [];
      }
      const parsed = responseSchema.safeParse(json);
      if (!parsed.success) return [];

      const rows: ExtractedTransaction[] = [];
      for (const item of parsed.data.items) {
        const source = byId.get(item.emailId);
        if (!source) continue; // model must not invent emails
        const viaBankAlert = isBankSender(source.from);
        rows.push({
          emailId: source.id,
          merchant: item.merchant,
          amount: item.amount,
          currency: item.currency,
          date: source.date,
          // Trust the model's income/expense call (it read the body); fall back
          // to the discovery heuristic when the model didn't label it.
          kind: item.kind ?? source.kind,
          // Flag bank-sender charges so dedup can drop alert mirrors (parity with
          // the deterministic path) even when the model resolves the real merchant.
          ...(viaBankAlert ? { viaBankAlert: true } : {}),
          description: `${source.subject} ${source.snippet}`,
        });
      }
      return rows;
    }

    // Bounded-concurrent: at most BATCH_CONCURRENCY model calls in flight.
    const out: ExtractedTransaction[] = [];
    let cursor = 0;
    const workers = Array.from(
      { length: Math.min(BATCH_CONCURRENCY, batches.length) || 0 },
      async () => {
        while (cursor < batches.length) {
          const batch = batches[cursor++];
          if (batch) out.push(...(await runBatch(batch)));
        }
      },
    );
    await Promise.all(workers);
    return out;
  };
}

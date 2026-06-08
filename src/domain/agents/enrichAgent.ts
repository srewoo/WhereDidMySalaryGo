import { z } from 'zod';
import type { LlmClient } from '../llm/client';
import type { CandidateEmail, ExtractedTransaction } from './types';

/**
 * Optional Merchant-agent enhancement (Agent 2).
 * For emails the deterministic parser couldn't read, ask the user's BYO-key
 * LLM to extract merchant + amount. Date and kind come from the original email,
 * never the model. Skipped entirely when no key/enricher is supplied.
 */

export type Enricher = (candidates: readonly CandidateEmail[]) => Promise<ExtractedTransaction[]>;

const SYSTEM = [
  'You extract payment details from receipt/invoice emails.',
  'For each email, return merchant and the single amount actually charged.',
  'Skip emails that are not a real charge (promos, refunds, OTPs).',
  'Respond ONLY with JSON: {"items":[{"emailId":"..","merchant":"..","amount":123.45,"currency":"INR"}]}.',
].join(' ');

const itemSchema = z.object({
  emailId: z.string().min(1),
  merchant: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().min(3).max(3).default('INR'),
});
const responseSchema = z.object({ items: z.array(itemSchema) });

function stripFences(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

const DEFAULT_BATCH = 25;

export function createLlmEnricher(client: LlmClient, batchSize = DEFAULT_BATCH): Enricher {
  return async (candidates) => {
    const out: ExtractedTransaction[] = [];
    const byId = new Map(candidates.map((c) => [c.id, c]));

    for (let i = 0; i < candidates.length; i += batchSize) {
      const batch = candidates.slice(i, i + batchSize);
      const payload = batch.map((c) => ({
        emailId: c.id,
        from: c.from,
        subject: c.subject,
        snippet: c.snippet,
      }));
      let text: string;
      try {
        text = await client.complete(
          [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: JSON.stringify(payload) },
          ],
          { maxTokens: 800, temperature: 0 },
        );
      } catch {
        continue; // a failed batch must not abort the scan
      }

      let json: unknown;
      try {
        json = JSON.parse(stripFences(text) || '{}');
      } catch {
        continue; // not JSON — skip this batch
      }
      const parsed = responseSchema.safeParse(json);
      if (!parsed.success) continue;

      for (const item of parsed.data.items) {
        const source = byId.get(item.emailId);
        if (!source) continue; // model must not invent emails
        out.push({
          emailId: source.id,
          merchant: item.merchant,
          amount: item.amount,
          currency: item.currency,
          date: source.date,
          kind: source.kind,
        });
      }
    }
    return out;
  };
}

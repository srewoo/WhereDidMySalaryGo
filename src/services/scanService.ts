import type { EmailProviderId } from '../domain/auth/providers';
import { scanSince } from '../domain/scan/scanWindow';
import { assembleScanResult, type ScanResult } from '../domain/agents/pipeline';
import { discoverFinancialEmails } from '../domain/agents/discoveryAgent';
import {
  chargeVerdict,
  extractTransactionsWithStats,
  guardHead,
  passesChargeGuards,
} from '../domain/agents/merchantAgent';
import type { Enricher } from '../domain/agents/enrichAgent';
import { createEmailSource } from '../integrations/email/source';

export interface ScanParams {
  readonly provider: EmailProviderId;
  readonly accessToken: string;
  readonly scanDays: number;
  readonly now: Date;
  /** Max emails to pull per scan (cost/latency guard). */
  readonly limit?: number;
  /**
   * Optional LLM enrichment. It is given ONLY the financial emails the
   * deterministic parser could not read — never the whole inbox.
   */
  readonly enrich?: Enricher;
  readonly fetchImpl?: typeof fetch;
}

export interface ScanOutcome extends ScanResult {
  /** True when the inbox had more matching emails than the scan limit. */
  readonly truncated: boolean;
  readonly scannedCount: number;
}

const DEFAULT_LIMIT = 300;

/**
 * Application-level orchestration: fetch the inbox within the scan window and
 * run it through the 6-agent pipeline. Returns the structured scan result.
 */
export async function runScan(params: ScanParams): Promise<ScanOutcome> {
  const source = createEmailSource(
    params.provider,
    params.accessToken,
    params.fetchImpl ? { fetchImpl: params.fetchImpl } : {},
  );
  const since = scanSince(params.now, params.scanDays).toISOString().slice(0, 10);
  const { emails, truncated } = await source.fetchEmails(since, params.limit ?? DEFAULT_LIMIT);

  // Agent 1 (Discovery) — keep only financial emails. Everything downstream,
  // including any LLM extraction, sees only this filtered subset.
  const candidates = discoverFinancialEmails(emails);
  const { transactions: extracted, stats } = extractTransactionsWithStats(candidates);
  // Track over-cap expenses by email id (a set, so the deterministic and LLM
  // paths can both contribute the same email without double-counting).
  const oversize = new Set(stats.oversizeExpenseIds);

  let all = extracted;
  if (params.enrich) {
    // LLM-first: extract for ALL financial emails (more accurate than regex on
    // statements/limits). Deterministic results fill any the model didn't cover.
    const llm = await params.enrich(candidates);
    // The deterministic guards (statement/limit/promo/refund + outlier cap) must
    // still apply to LLM output — the model is asked to skip these, but it can't
    // be the only safeguard or a statement balance would corrupt the totals.
    const byHead = new Map(candidates.map((c) => [c.id, guardHead(c.subject, c.snippet)]));
    const guardedLlm = llm.filter((t) =>
      passesChargeGuards(byHead.get(t.emailId) ?? '', t.amount, t.kind),
    );
    // Count any LLM-extracted charge the over-cap guard excluded, so a big-ticket
    // expense the model read is surfaced rather than silently dropped.
    for (const t of llm) {
      if (chargeVerdict(byHead.get(t.emailId) ?? '', t.amount, t.kind) === 'oversize-expense') {
        oversize.add(t.emailId);
      }
    }
    // Deterministic results fill any email the (guarded) model output didn't cover.
    const covered = new Set(guardedLlm.map((t) => t.emailId));
    all = [...guardedLlm, ...extracted.filter((t) => !covered.has(t.emailId))];
  }

  const result = assembleScanResult(all, params.now, { oversizeExpenseIds: [...oversize] });
  return { ...result, truncated, scannedCount: emails.length };
}

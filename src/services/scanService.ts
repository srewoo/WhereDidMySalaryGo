import type { EmailProviderId } from '../domain/auth/providers';
import { scanSince } from '../domain/scan/scanWindow';
import { assembleScanResult, type ScanResult } from '../domain/agents/pipeline';
import { discoverFinancialEmails } from '../domain/agents/discoveryAgent';
import { extractTransactions } from '../domain/agents/merchantAgent';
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
  // including any LLM enrichment, sees only this filtered subset.
  const candidates = discoverFinancialEmails(emails);
  const extracted = extractTransactions(candidates);

  let all = extracted;
  if (params.enrich) {
    const parsedIds = new Set(extracted.map((t) => t.emailId));
    const unparsed = candidates.filter((c) => !parsedIds.has(c.id));
    const enriched = await params.enrich(unparsed);
    all = [...extracted, ...enriched];
  }

  const result = assembleScanResult(all, params.now);
  return { ...result, truncated, scannedCount: emails.length };
}

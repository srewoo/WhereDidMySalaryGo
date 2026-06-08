import type { Category, Transaction } from '../types';

/** A raw email as fetched from Gmail / Microsoft Graph (read-only). */
export interface RawEmail {
  readonly id: string;
  /** Sender, e.g. "Netflix <info@account.netflix.com>" or a bare address. */
  readonly from: string;
  readonly subject: string;
  readonly snippet: string;
  /** ISO date (YYYY-MM-DD). */
  readonly date: string;
}

export type EmailKind = 'expense' | 'income';

/** Output of the Discovery agent: an email judged financially relevant. */
export interface CandidateEmail extends RawEmail {
  readonly kind: EmailKind;
  /** Why it was kept — useful for debugging/telemetry. */
  readonly signal: string;
}

/** Output of the Merchant agent — a structured charge, before categorisation. */
export interface ExtractedTransaction {
  readonly emailId: string;
  readonly merchant: string;
  readonly amount: number;
  readonly currency: string;
  readonly date: string;
  readonly kind: EmailKind;
}

/** A fully categorised expense transaction (Category agent output). */
export type CategorizedTransaction = Transaction & { readonly emailId: string };

export type { Category };

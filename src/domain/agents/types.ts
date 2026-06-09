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
  /**
   * True when this charge came from a bank/card debit-alert email (not a
   * merchant receipt). Such an alert mirrors a real receipt for the same
   * purchase, so dedup drops it when a receipt is present — but two genuinely
   * distinct merchant receipts (both false) are never merged. Carried because
   * the merchant name alone can't reveal the origin: an alert's merchant is
   * pulled from "debited … at Amazon" and reads identically to the receipt's.
   */
  readonly viaBankAlert?: boolean;
  /**
   * Email subject + snippet, kept so the Category agent can read intent words
   * (e.g. "EMI", "loan") that the sender-derived merchant name misses.
   */
  readonly description?: string;
}

/** A fully categorised expense transaction (Category agent output). */
export type CategorizedTransaction = Transaction & { readonly emailId: string };

export type { Category };

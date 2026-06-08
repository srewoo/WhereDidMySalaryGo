export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  readonly role: ChatRole;
  readonly content: string;
}

export interface CompleteOptions {
  /** Hard cap on output tokens (PRD §8). */
  maxTokens?: number;
  /** 0–0.2 for factual finance work. */
  temperature?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
}

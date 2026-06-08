import type { LlmProviderId } from './providers';
import { PROVIDERS } from './providers';

export interface KeyValidation {
  readonly valid: boolean;
  /** Present only when invalid — a short, user-facing reason. */
  readonly reason?: string;
}

/**
 * Validates the *shape* of a BYO API key for the given provider.
 * This is a cheap client-side guard before any network call — it does not
 * verify the key is live (that happens on the first real provider request).
 */
export function validateApiKey(provider: LlmProviderId, rawKey: string): KeyValidation {
  const key = rawKey.trim();
  if (key.length === 0) {
    return { valid: false, reason: 'Enter your API key' };
  }
  const { keyPattern, keyHint, label } = PROVIDERS[provider];
  if (!keyPattern.test(key)) {
    return { valid: false, reason: `Doesn't look like a ${label} key (${keyHint})` };
  }
  return { valid: true };
}

/** Masks a key for display, keeping a short suffix for recognition. */
export function maskApiKey(rawKey: string): string {
  const key = rawKey.trim();
  if (key.length <= 8) return '•'.repeat(key.length);
  const prefix = key.slice(0, key.indexOf('-') + 1 || 3);
  const suffix = key.slice(-4);
  return `${prefix}${'•'.repeat(12)}${suffix}`;
}

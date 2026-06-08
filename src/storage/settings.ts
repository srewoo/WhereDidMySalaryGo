import { z } from 'zod';
import { PROVIDERS, type LlmProviderId } from '../domain/llm/providers';
import { clampScanDays, DEFAULT_SCAN_DAYS } from '../domain/scan/scanWindow';

const providerIdSchema = z.enum(Object.keys(PROVIDERS) as [LlmProviderId, ...LlmProviderId[]]);

export const settingsSchema = z.object({
  aiProvider: providerIdSchema,
  aiModel: z.string().min(1),
  /**
   * BYO API key. Stored in chrome.storage.local (per-device, not synced).
   * NOTE: production must wrap this with WebCrypto envelope encryption before
   * persisting — never sync and never log it.
   */
  apiKey: z.string(),
  scanDays: z.number().transform(clampScanDays),
  plan: z.enum(['free', 'premium']),
  /**
   * When true, the UI is populated with sample data so the experience can be
   * explored without connecting a real inbox. Off by default — a fresh install
   * shows onboarding + empty states, never fabricated financials.
   */
  demoMode: z.boolean().default(false),
});

export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  aiProvider: 'anthropic',
  aiModel: 'claude-haiku-4-5',
  apiKey: '',
  scanDays: DEFAULT_SCAN_DAYS,
  plan: 'free',
  demoMode: false,
};

const STORAGE_KEY = 'wdmsg:settings';

/** Minimal async key-value contract — satisfied by chrome.storage.local. */
export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

function memoryStore(): KeyValueStore {
  const map = new Map<string, unknown>();
  return {
    get: (key) => Promise.resolve(map.get(key)),
    set: (key, value) => {
      map.set(key, value);
      return Promise.resolve();
    },
  };
}

function chromeStore(): KeyValueStore {
  return {
    async get(key) {
      const result: Record<string, unknown> = await chrome.storage.local.get(key);
      return result[key];
    },
    async set(key, value) {
      await chrome.storage.local.set({ [key]: value });
    },
  };
}

/** Resolves the real chrome store when available, else an in-memory fallback. */
export function defaultStore(): KeyValueStore {
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage?.local !== undefined;
  return hasChrome ? chromeStore() : memoryStore();
}

export async function loadSettings(store: KeyValueStore = defaultStore()): Promise<Settings> {
  const raw = await store.get(STORAGE_KEY);
  const parsed = settingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function saveSettings(
  patch: Partial<Settings>,
  store: KeyValueStore = defaultStore(),
): Promise<Settings> {
  const current = await loadSettings(store);
  const next = settingsSchema.parse({ ...current, ...patch });
  await store.set(STORAGE_KEY, next);
  return next;
}

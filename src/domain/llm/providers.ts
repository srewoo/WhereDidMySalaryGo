/**
 * Registry of supported BYO-key LLM providers and their latest models.
 * Users supply their own API key; we never proxy or store it server-side.
 */

export type LlmProviderId = 'openai' | 'google' | 'anthropic';

/** Free tier may only use 'free' models; Premium unlocks all (PRD §15). */
export type ModelTier = 'free' | 'premium';

export interface LlmModel {
  readonly id: string;
  readonly label: string;
  readonly tier: ModelTier;
  readonly note: string;
  /**
   * "Thinking"/reasoning model. These reject a custom temperature (only the
   * provider default is allowed) and, for OpenAI, require `max_completion_tokens`
   * instead of `max_tokens`. Adapters honour this flag.
   */
  readonly reasoning?: boolean;
}

export interface LlmProvider {
  readonly id: LlmProviderId;
  readonly label: string;
  /** Human-readable key shape, shown as a hint. */
  readonly keyHint: string;
  /** Regex the API key must match before we attempt a call. */
  readonly keyPattern: RegExp;
  readonly consoleUrl: string;
  readonly models: readonly LlmModel[];
}

export const PROVIDERS: Readonly<Record<LlmProviderId, LlmProvider>> = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    keyHint: 'sk-ant-…',
    keyPattern: /^sk-ant-[A-Za-z0-9_-]{20,}$/,
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    models: [
      {
        id: 'claude-opus-4-8',
        label: 'Claude Opus 4.8',
        tier: 'premium',
        note: 'Best reasoning · richest insights',
      },
      {
        id: 'claude-sonnet-4-6',
        label: 'Claude Sonnet 4.6',
        tier: 'premium',
        note: 'Balanced speed & cost',
      },
      {
        id: 'claude-haiku-4-5',
        label: 'Claude Haiku 4.5',
        tier: 'free',
        note: 'Fastest · cheapest scans',
      },
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    keyHint: 'sk-… or sk-proj-…',
    keyPattern: /^sk-(proj-)?[A-Za-z0-9_-]{20,}$/,
    consoleUrl: 'https://platform.openai.com/api-keys',
    models: [
      { id: 'gpt-5.1', label: 'GPT-5.1', tier: 'premium', note: 'Latest flagship', reasoning: true },
      { id: 'gpt-5', label: 'GPT-5', tier: 'premium', note: 'High quality', reasoning: true },
      { id: 'gpt-5-mini', label: 'GPT-5 mini', tier: 'free', note: 'Fast · low cost', reasoning: true },
    ],
  },
  google: {
    id: 'google',
    label: 'Google',
    keyHint: 'AIza…',
    keyPattern: /^AIza[A-Za-z0-9_-]{35}$/,
    consoleUrl: 'https://aistudio.google.com/app/apikey',
    models: [
      { id: 'gemini-3-pro', label: 'Gemini 3 Pro', tier: 'premium', note: 'Latest flagship' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', tier: 'free', note: 'Fast · low cost' },
    ],
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as LlmProviderId[];

export function getProvider(id: LlmProviderId): LlmProvider {
  return PROVIDERS[id];
}

export function listModels(id: LlmProviderId): readonly LlmModel[] {
  return PROVIDERS[id].models;
}

export function findModel(providerId: LlmProviderId, modelId: string): LlmModel | undefined {
  return PROVIDERS[providerId].models.find((m) => m.id === modelId);
}

/**
 * Cheapest model for a provider — used for high-volume, simple work like
 * transaction extraction (the AI Coach narrative still uses the user's choice).
 */
export function cheapestModel(providerId: LlmProviderId): string {
  const models = PROVIDERS[providerId].models;
  const free = models.find((m) => m.tier === 'free');
  return (free ?? models[models.length - 1] ?? models[0])!.id;
}

/** Models a given plan may select. Premium → all; Free → free-tier only. */
export function modelsForPlan(providerId: LlmProviderId, isPremium: boolean): readonly LlmModel[] {
  const models = PROVIDERS[providerId].models;
  return isPremium ? models : models.filter((m) => m.tier === 'free');
}

export function isModelAllowedForPlan(
  providerId: LlmProviderId,
  modelId: string,
  isPremium: boolean,
): boolean {
  const model = findModel(providerId, modelId);
  if (!model) return false;
  return isPremium || model.tier === 'free';
}

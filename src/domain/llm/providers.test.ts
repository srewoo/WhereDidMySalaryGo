import { describe, expect, it } from 'vitest';
import {
  PROVIDER_IDS,
  PROVIDERS,
  cheapestModel,
  findModel,
  getProvider,
  isModelAllowedForPlan,
  listModels,
  modelsForPlan,
} from './providers';

describe('providers registry', () => {
  it('should expose openai, google and anthropic', () => {
    expect(PROVIDER_IDS.sort()).toEqual(['anthropic', 'google', 'openai']);
  });

  it('should give every provider at least one free-tier model', () => {
    for (const id of PROVIDER_IDS) {
      const free = listModels(id).filter((m) => m.tier === 'free');
      expect(free.length).toBeGreaterThan(0);
    }
  });

  it('should include the latest flagship models per provider', () => {
    expect(findModel('anthropic', 'claude-opus-4-8')).toBeDefined();
    expect(findModel('openai', 'gpt-5.1')).toBeDefined();
    expect(findModel('google', 'gemini-3-pro')).toBeDefined();
  });

  it('should return undefined for an unknown model', () => {
    expect(findModel('anthropic', 'gpt-5')).toBeUndefined();
  });

  it('cheapestModel should return a free-tier model per provider', () => {
    expect(cheapestModel('anthropic')).toBe('claude-haiku-4-5');
    expect(cheapestModel('openai')).toBe('gpt-5-mini');
    expect(cheapestModel('google')).toBe('gemini-2.5-flash');
  });

  it('getProvider should return the matching provider object', () => {
    expect(getProvider('openai')).toBe(PROVIDERS.openai);
  });
});

describe('plan gating', () => {
  it('should restrict free plan to free-tier models only', () => {
    const free = modelsForPlan('anthropic', false);
    expect(free.every((m) => m.tier === 'free')).toBe(true);
  });

  it('should unlock all models for premium', () => {
    const all = modelsForPlan('anthropic', true);
    expect(all.length).toBe(PROVIDERS.anthropic.models.length);
  });

  it('should block a premium model on the free plan', () => {
    expect(isModelAllowedForPlan('anthropic', 'claude-opus-4-8', false)).toBe(false);
    expect(isModelAllowedForPlan('anthropic', 'claude-opus-4-8', true)).toBe(true);
  });

  it('should allow a free model on the free plan', () => {
    expect(isModelAllowedForPlan('anthropic', 'claude-haiku-4-5', false)).toBe(true);
  });

  it('should reject an unknown model regardless of plan', () => {
    expect(isModelAllowedForPlan('openai', 'nope', true)).toBe(false);
  });
});

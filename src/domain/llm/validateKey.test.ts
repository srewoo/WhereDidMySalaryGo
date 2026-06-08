import { describe, expect, it } from 'vitest';
import { maskApiKey, validateApiKey } from './validateKey';

describe('validateApiKey', () => {
  it('should reject an empty key', () => {
    const r = validateApiKey('anthropic', '   ');
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/enter/i);
  });

  it('should accept a well-formed Anthropic key', () => {
    expect(validateApiKey('anthropic', 'sk-ant-api03-abcdef1234567890abcdef').valid).toBe(true);
  });

  it('should accept OpenAI sk- and sk-proj- keys', () => {
    expect(validateApiKey('openai', 'sk-abcdef1234567890abcdef').valid).toBe(true);
    expect(validateApiKey('openai', 'sk-proj-abcdef1234567890abcdef').valid).toBe(true);
  });

  it('should accept a Google AIza key of the right length', () => {
    expect(validateApiKey('google', `AIza${'a'.repeat(35)}`).valid).toBe(true);
  });

  it('should reject a key with the wrong provider prefix', () => {
    const r = validateApiKey('anthropic', 'sk-abcdef1234567890abcdef');
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/Anthropic/);
  });

  it('should reject a too-short Google key', () => {
    expect(validateApiKey('google', 'AIzaShort').valid).toBe(false);
  });

  it('should trim surrounding whitespace before validating', () => {
    expect(validateApiKey('anthropic', '  sk-ant-api03-abcdef1234567890abcdef  ').valid).toBe(true);
  });
});

describe('maskApiKey', () => {
  it('should keep the prefix and last four characters', () => {
    const masked = maskApiKey('sk-ant-api03-abcdef1234567890abXYZ9');
    expect(masked.startsWith('sk-')).toBe(true);
    expect(masked.endsWith('XYZ9')).toBe(true);
    expect(masked).toContain('•');
  });

  it('should fully mask very short strings', () => {
    expect(maskApiKey('abcd')).toBe('••••');
  });
});

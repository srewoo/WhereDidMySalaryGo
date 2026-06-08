import { webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { challengeFromVerifier, createCodeVerifier, createState } from './pkce';

const crypto = webcrypto as unknown as Crypto;

describe('challengeFromVerifier', () => {
  it('should match the RFC 7636 S256 test vector', async () => {
    // From RFC 7636 Appendix B.
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const challenge = await challengeFromVerifier(verifier, crypto);
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('should produce URL-safe output (no +, /, or =)', async () => {
    const challenge = await challengeFromVerifier('some-verifier-value', crypto);
    expect(challenge).not.toMatch(/[+/=]/);
  });
});

describe('createCodeVerifier', () => {
  it('should produce a verifier of the requested length from the allowed charset', () => {
    const v = createCodeVerifier(crypto, 64);
    expect(v).toHaveLength(64);
    expect(v).toMatch(/^[A-Za-z0-9\-._~]+$/);
  });

  it('should produce different verifiers across calls', () => {
    expect(createCodeVerifier(crypto)).not.toBe(createCodeVerifier(crypto));
  });
});

describe('createState', () => {
  it('should produce a non-empty URL-safe token', () => {
    const s = createState(crypto);
    expect(s.length).toBeGreaterThan(0);
    expect(s).not.toMatch(/[+/=]/);
  });
});

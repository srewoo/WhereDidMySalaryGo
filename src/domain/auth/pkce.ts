/** PKCE helpers (RFC 7636) for the OAuth authorization-code flow. */

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Cryptographically-random code verifier (43–128 chars of the allowed set). */
export function createCodeVerifier(crypto: Crypto = globalThis.crypto, length = 64): string {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const random = new Uint8Array(length);
  crypto.getRandomValues(random);
  let out = '';
  for (const r of random) out += charset[r % charset.length];
  return out;
}

/** S256 challenge = BASE64URL(SHA-256(verifier)). */
export async function challengeFromVerifier(
  verifier: string,
  crypto: Crypto = globalThis.crypto,
): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

/** Random opaque value to bind the request to the callback (CSRF defence). */
export function createState(crypto: Crypto = globalThis.crypto): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

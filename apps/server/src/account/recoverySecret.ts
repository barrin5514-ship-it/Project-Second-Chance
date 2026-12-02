import { createHash } from 'node:crypto';

const DOMAIN = Buffer.from('psc-recovery-secret-v1', 'utf8');
const SEPARATOR = Buffer.from([0]);
const BASE64URL_43 = /^[A-Za-z0-9_-]{43}$/;

function decodeRaw(raw: string): Buffer | null {
  if (!BASE64URL_43.test(raw)) return null;
  try {
    const bytes = Buffer.from(raw, 'base64url');
    return bytes.length === 32 && bytes.toString('base64url') === raw ? bytes : null;
  } catch {
    return null;
  }
}

/**
 * The browser keeps the raw 32-byte secret; only this domain-separated hash is
 * transmitted. The server applies an Argon2id verifier to the transmitted hash.
 */
export function deriveRecoverySecretHash(rawBase64url: string): string | null {
  const raw = decodeRaw(rawBase64url);
  if (raw === null) return null;
  return createHash('sha256').update(Buffer.concat([DOMAIN, SEPARATOR, raw])).digest('base64url');
}

export function validateTransmittedRecoverySecretHash(value: unknown): value is string {
  return typeof value === 'string' && BASE64URL_43.test(value) && Buffer.from(value, 'base64url').length === 32;
}

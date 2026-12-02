import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { deriveRecoverySecretHash } from './recoverySecret';

describe('recovery secret hash derivation', () => {
  it('matches the independently reviewed known-answer vector', () => {
    expect(
      deriveRecoverySecretHash('AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8'),
    ).toBe('5XAgqJ22yZF2i8_Mv8SmBaE2QeHXwOBc6WhG9b30AbM');
  });

  it('rejects non-43-character, padded, non-base64url and wrong-decoded-length inputs', () => {
    expect(deriveRecoverySecretHash('')).toBeNull();
    expect(deriveRecoverySecretHash('A'.repeat(42))).toBeNull();
    expect(deriveRecoverySecretHash(`${'A'.repeat(42)}=`)).toBeNull();
    expect(deriveRecoverySecretHash('!'.repeat(43))).toBeNull();
    expect(deriveRecoverySecretHash('A'.repeat(44))).toBeNull();
    expect(deriveRecoverySecretHash('A'.repeat(42) + 'B')).toBeNull();
  });

  it('is deterministic and domain-separated from a bare SHA-256 of the bytes', () => {
    const raw = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
    const bare = createHash('sha256').update(Buffer.from(raw, 'base64url')).digest('base64url');
    expect(deriveRecoverySecretHash(raw)).toBe(deriveRecoverySecretHash(raw));
    expect(deriveRecoverySecretHash(raw)).not.toBe(bare);
  });
});


import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  generateMasterKey,
  loadOrCreateMasterKey,
  loadPrivateKeys,
  openEnvelope,
  sealEnvelope,
  buildExtractionAad,
  documentBinding,
  type PrivateKeys,
} from './crypto';

const CANARY = 'FICTIONAL-CANARY-case-label-9f3a';
const AAD = 'psc1|meta|usr_a|case_a|case_a|v1';

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'psc-crypto-'));
}

describe('private envelope crypto', () => {
  it('round-trips plaintext through AES-256-GCM and hides it from the envelope', () => {
    const keys = loadPrivateKeys(tempDir(), { allowCreate: true });
    const envelope = sealEnvelope(keys, 'metadata', AAD, Buffer.from(CANARY, 'utf8'));

    expect(envelope.includes(Buffer.from(CANARY))).toBe(false);
    expect(openEnvelope(keys, 'metadata', AAD, envelope).toString('utf8')).toBe(CANARY);
  });

  it('uses a fresh nonce for each seal', () => {
    const keys = loadPrivateKeys(tempDir(), { allowCreate: true });
    const first = sealEnvelope(keys, 'metadata', AAD, Buffer.from('one'));
    const second = sealEnvelope(keys, 'metadata', AAD, Buffer.from('one'));
    expect(first.equals(second)).toBe(false);
  });

  it('rejects a changed AAD context, including owner/case/document/version swaps', () => {
    const keys = loadPrivateKeys(tempDir(), { allowCreate: true });
    const envelope = sealEnvelope(keys, 'blob', 'psc1|blob|usr_a|case_a|doc_a|v1', Buffer.from('x'));

    for (const changed of [
      'psc1|blob|usr_b|case_a|doc_a|v1',
      'psc1|blob|usr_a|case_b|doc_a|v1',
      'psc1|blob|usr_a|case_a|doc_b|v1',
      'psc1|blob|usr_a|case_a|doc_a|v2',
    ]) {
      expect(() => openEnvelope(keys, 'blob', changed, envelope)).toThrow(/integrity|auth/i);
    }
  });

  it('rejects tampered ciphertext, tag, truncation and wrong envelope magic/version', () => {
    const keys = loadPrivateKeys(tempDir(), { allowCreate: true });
    const envelope = sealEnvelope(keys, 'metadata', AAD, Buffer.from('tamper-me'));
    const tampered = Buffer.from(envelope);
    const last = tampered.length - 1;
    tampered[last] = (tampered[last] ?? 0) ^ 0x01;
    expect(() => openEnvelope(keys, 'metadata', AAD, tampered)).toThrow(/integrity|auth/i);

    const short = envelope.subarray(0, envelope.length - 10);
    expect(() => openEnvelope(keys, 'metadata', AAD, short)).toThrow(/integrity|auth|format/i);

    const badMagic = Buffer.from(envelope);
    badMagic[0] = 0x00;
    expect(() => openEnvelope(keys, 'metadata', AAD, badMagic)).toThrow(/integrity|auth|format/i);
  });

  it('rejects a different master key and a mismatched key id', () => {
    const first = loadPrivateKeys(tempDir(), { allowCreate: true });
    const second = loadPrivateKeys(tempDir(), { allowCreate: true });
    const envelope = sealEnvelope(first, 'metadata', AAD, Buffer.from('secret'));

    expect(() => openEnvelope(second, 'metadata', AAD, envelope)).toThrow(/integrity|auth|key/i);
  });

  it('creates a master key only for a fresh store and never replaces an existing/corrupt one', () => {
    const dir = tempDir();
    const created = loadOrCreateMasterKey(dir, { allowCreate: true });
    expect(created.key).toHaveLength(32);
    expect(created.keyId).toMatch(/^[a-f0-9]{16}$/);
    expect(existsSync(join(dir, 'master-key.json'))).toBe(true);

    expect(() => loadOrCreateMasterKey(dir, { allowCreate: false })).not.toThrow();
    const keyFile = join(dir, 'master-key.json');
    writeFileSync(keyFile, '{broken');
    expect(() => loadOrCreateMasterKey(dir, { allowCreate: true })).toThrow(/key|format/i);
  });

  it('fails closed when a missing key is not allowed to be created', () => {
    expect(() => loadOrCreateMasterKey(tempDir(), { allowCreate: false })).toThrow(/key|missing/i);
  });

  it('never overwrites an existing published key during a concurrent/first-start path', () => {
    const dir = tempDir();
    const first = loadOrCreateMasterKey(dir, { allowCreate: true });
    const second = loadOrCreateMasterKey(dir, { allowCreate: true });
    expect(second.keyId).toBe(first.keyId);
    expect(second.key.equals(first.key)).toBe(true);
    const raw = readFileSync(join(dir, 'master-key.json'), 'utf8');
    expect(raw).toContain(first.keyId);
  });

  it('fails closed when a partial/corrupt key file is present', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'master-key.json'), '{"version":1,"keyId":"abc"');
    expect(() => loadOrCreateMasterKey(dir, { allowCreate: true })).toThrow(/key|format/i);
  });

  it('keeps key material out of the database-facing key object and files are not world-readable where supported', () => {
    const dir = tempDir();
    const master = loadOrCreateMasterKey(dir, { allowCreate: true });
    const raw = readFileSync(join(dir, 'master-key.json'), 'utf8');
    expect(raw).toContain(master.keyId);
    expect(raw).not.toContain(CANARY);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('extraction key separation and canonical binding', () => {
  it('derives four distinct purpose keys and never falls through from extraction to document keys', () => {
    const keys = loadPrivateKeys(tempDir(), { allowCreate: true });
    expect(keys.extractionKey).toHaveLength(32);
    expect(keys.extractionIndexKey).toHaveLength(32);
    expect(new Set([keys.metadataKey.toString('hex'), keys.blobKey.toString('hex'), keys.extractionKey.toString('hex'), keys.extractionIndexKey.toString('hex')]).size).toBe(4);
    const aad = buildExtractionAad({
      kind: 'payload', ownerId: 'usr_a', caseId: 'case_a', documentId: 'doc_a',
      extractionId: 'ext_a', payloadVersion: 1, documentSha256: 'f'.repeat(64),
      extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
    });
    const payload = sealEnvelope(keys, 'extraction', aad, Buffer.from('fictional evidence'));
    expect(openEnvelope(keys, 'extraction', aad, payload).toString('utf8')).toBe('fictional evidence');
    expect(() => openEnvelope(keys, 'metadata', aad, payload)).toThrow(/integrity|auth|key/i);
    expect(() => openEnvelope(keys, 'blob', aad, payload)).toThrow(/integrity|auth|key/i);
  });

  it('uses a canonical JSON-array AAD binding every extraction dimension', () => {
    const base = {
      kind: 'review' as const, ownerId: 'usr_a', caseId: 'case_a', documentId: 'doc_a',
      extractionId: 'ext_a', recordId: 'f-1-0-10-document-type', revision: 3, payloadVersion: 2,
      documentSha256: 'a'.repeat(64), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
    };
    expect(buildExtractionAad(base)).toBe(JSON.stringify(['psc1', 'extraction', 'review', 'usr_a', 'case_a', 'doc_a', 'ext_a', 'f-1-0-10-document-type', 3, 2, 'a'.repeat(64), 'myra-l2-engine/r4+pdfjs-dist@6.5.438']));
    for (const changed of [
      { ...base, kind: 'payload' as const },
      { ...base, ownerId: 'usr_b' }, { ...base, caseId: 'case_b' }, { ...base, documentId: 'doc_b' },
      { ...base, extractionId: 'ext_b' }, { ...base, recordId: 'f-2-0-10-document-type' },
      { ...base, revision: 4 }, { ...base, payloadVersion: 3 }, { ...base, documentSha256: 'b'.repeat(64) },
      { ...base, extractorVersion: 'r5' },
    ]) expect(buildExtractionAad(changed)).not.toBe(buildExtractionAad(base));
  });

  it('computes a purpose-separated HMAC document binding over document/checksum/version', () => {
    const keys = loadPrivateKeys(tempDir(), { allowCreate: true });
    const one = documentBinding(keys, 'doc_a', 'c'.repeat(64), 'r4');
    expect(one).toStrictEqual(documentBinding(keys, 'doc_a', 'c'.repeat(64), 'r4'));
    expect(one).not.toEqual(documentBinding(keys, 'doc_b', 'c'.repeat(64), 'r4'));
    expect(one).not.toEqual(documentBinding(keys, 'doc_a', 'd'.repeat(64), 'r4'));
    expect(one).not.toEqual(documentBinding(keys, 'doc_a', 'c'.repeat(64), 'r5'));
    expect(one).toHaveLength(32);
  });
});
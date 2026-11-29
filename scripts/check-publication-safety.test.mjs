import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { prohibitedPath, scanText } from './check-publication-safety.mjs';

// Construct synthetic values at runtime so this test file itself does not
// contain the prohibited literal it is testing.
const syntheticUserPath = ['C:', 'Users', 'some-user', 'Documents', 'project'].join('\\');
const syntheticPublicPath = ['C:', 'Users', 'Public', 'example'].join('\\');
const syntheticKeyMarker = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
const syntheticGithubToken = ['ghp_', 'abcdefghijklmnopqrstuvwxyz0123456789'].join('');

test('detects an absolute Windows user path without printing it', () => {
  const findings = scanText(`owner workspace: ${syntheticUserPath}`);
  assert.ok(findings.some((finding) => finding.category === 'absolute-user-path'));
  // JSON manifests store the same path with doubled backslashes.
  const jsonFindings = scanText(JSON.stringify({ path: syntheticUserPath }));
  assert.ok(jsonFindings.some((finding) => finding.category === 'absolute-user-path'));
});

test('detects a private-key marker and a high-confidence token', () => {
  const findings = scanText(`${syntheticKeyMarker}\nAAAA\n${syntheticGithubToken}`);
  assert.ok(findings.some((finding) => finding.category === 'private-key-marker'));
  assert.ok(findings.some((finding) => finding.category === 'github-token'));
});

test('accepts portable placeholders and rejects absolute user paths', () => {
  assert.deepEqual(scanText('<repo>/docs/evidence/example.md and <isolated-copy>/test'), []);
  assert.deepEqual(scanText(syntheticPublicPath), [{ category: 'absolute-user-path' }]);
  assert.deepEqual(prohibitedPath('docs/evidence/example.md'), []);
  assert.deepEqual(prohibitedPath('.env.example'), []);
});

test('rejects environment/database/key/ciphertext paths but not the example file', () => {
  assert.ok(prohibitedPath('.env').some((finding) => finding.category === 'environment-file'));
  assert.ok(prohibitedPath('data/store.sqlite').some((finding) => finding.category === 'database-file'));
  assert.ok(prohibitedPath('keys/master.key').some((finding) => finding.category === 'private-key-file'));
  assert.ok(
    prohibitedPath('runtime/blobs/aa/blob.psc').some(
      (finding) => finding.category === 'managed-ciphertext' || finding.category === 'runtime-directory',
    ),
  );
  assert.deepEqual(prohibitedPath('.env.example'), []);
});

// A synthetic express-session signed cookie: "s:<sid>.<signature>", usually
// URL-encoded. Random-looking but generated here, never a real session.
const syntheticSid = 'SyntheticSessionId0123456789abcd';
const syntheticSignature = 'SyntheticSignature0123456789abcdefghijklm';
const syntheticCookie = ['psc_auth_sid', '=', 's%3A', syntheticSid, '.', syntheticSignature].join('');

test('detects a session cookie value in a header, a jar dump or a bare signed value (A7 closeout)', () => {
  for (const text of [
    `Set-Cookie: ${syntheticCookie}; Path=/; HttpOnly`,
    `cookie ${syntheticCookie}`,
    JSON.stringify({ name: 'psc_auth_sid', value: ['s%3A', syntheticSid, '.', syntheticSignature].join('') }),
    ['connect.sid=s:', syntheticSid, '.', syntheticSignature].join(''),
  ]) {
    assert.ok(
      scanText(text).some((finding) => finding.category === 'session-cookie'),
      'expected a session-cookie finding',
    );
  }
});

// Decoded ("s:" not "s%3A") signed values stored apart from the cookie name,
// as in a browser storage-state file or a cookie-jar dump.
const decodedValue = ['s', ':', syntheticSid, '.', syntheticSignature].join('');
const decodedBase64Value = ['s', ':', syntheticSid, '.', 'Synthetic+Signature/0123456789abcdefghij'].join('');

test('detects a decoded signed session value stored separately from its cookie name (A7 Task 2)', () => {
  for (const text of [
    JSON.stringify({ cookies: [{ name: 'psc_auth_sid', value: decodedValue, path: '/' }] }, null, 2),
    `name: psc_auth_sid\nvalue: ${decodedValue}\n`,
    `psc_auth_sid\tTRUE\t/\tFALSE\t0\tvalue\t${decodedBase64Value}`,
    `"value":"${decodedValue}"`,
  ]) {
    assert.ok(
      scanText(text).some((finding) => finding.category === 'session-cookie'),
      'expected a session-cookie finding for a decoded value',
    );
  }
});

test('does not flag ordinary prefixed text that resembles a decoded value', () => {
  assert.deepEqual(scanText('const status: Status = s.value;'), []);
  assert.deepEqual(scanText('class:abcdefghijklmnopqrstuvwxyz.abcdefghijklmnopqrstuv'), []);
  assert.deepEqual(scanText("reason: 's:short.value'"), []);
});

test('CLI reports a decoded session value without printing it', () => {
  const root = mkdtempSync(join(tmpdir(), 'psc-publication-decoded-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: root });
    writeFileSync(join(root, 'state.json'), JSON.stringify({ cookies: [{ name: 'psc_auth_sid', value: decodedValue }] }));
    const result = spawnSync(process.execPath, [resolve('scripts/check-publication-safety.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /state\.json: session-cookie/);
    assert.doesNotMatch(result.stderr + result.stdout, new RegExp(syntheticSid));
    assert.doesNotMatch(result.stderr + result.stdout, new RegExp(syntheticSignature));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('does not flag code or docs that only name the session cookie', () => {
  assert.deepEqual(scanText("export const AUTH_COOKIE = 'psc_auth_sid';"), []);
  assert.deepEqual(scanText("const cookie = setCookie.find((value) => value.startsWith('psc_auth_sid='))"), []);
  assert.deepEqual(scanText('extraHTTPHeaders: { Cookie: `${cookie!.name}=${cookie!.value}` }'), []);
});

test('CLI reports a session cookie without printing its value', () => {
  const root = mkdtempSync(join(tmpdir(), 'psc-publication-cookie-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: root });
    writeFileSync(join(root, 'out.txt'), `Set-Cookie: ${syntheticCookie}; Path=/\n`);
    const result = spawnSync(process.execPath, [resolve('scripts/check-publication-safety.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /out\.txt: session-cookie/);
    assert.doesNotMatch(result.stderr, new RegExp(syntheticSid));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CLI exits nonzero for a synthetic violation and explains only the category', () => {
  const root = mkdtempSync(join(tmpdir(), 'psc-publication-cli-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: root });
    writeFileSync(join(root, 'synthetic.txt'), `private path: ${syntheticUserPath}\n`);
    writeFileSync(join(root, 'synthetic.json'), JSON.stringify({ path: syntheticUserPath }));
    const result = spawnSync(process.execPath, [resolve('scripts/check-publication-safety.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /synthetic\.txt: absolute-user-path/);
    assert.match(result.stderr, /synthetic\.json: absolute-user-path/);
    assert.doesNotMatch(result.stderr, /some-user/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CLI exits zero for a clean fixture with portable placeholders', () => {
  const root = mkdtempSync(join(tmpdir(), 'psc-publication-clean-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: root });
    writeFileSync(join(root, 'README.md'), '<repo>/docs/evidence/example.md\n');
    const result = spawnSync(process.execPath, [resolve('scripts/check-publication-safety.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0);
    assert.match(result.stdout, /publication-safety: no prohibited content/);
    assert.equal(result.stderr, '');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

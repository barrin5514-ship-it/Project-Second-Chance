import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { scanHistory } from './check-publication-history.mjs';

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'psc-history-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['config', 'user.email', 'history@example.test'], { cwd: root });
  execFileSync('git', ['config', 'user.name', 'History Test'], { cwd: root });
  writeFileSync(join(root, 'README.md'), '<repo>/docs/example.md\n');
  execFileSync('git', ['add', '.'], { cwd: root });
  execFileSync('git', ['commit', '-qm', 'clean'], { cwd: root });
  return root;
}

test('accepts a clean reachable history', () => {
  const root = repo();
  try {
    assert.deepEqual(scanHistory(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function commitThenRemove(root, path, content) {
  writeFileSync(join(root, path), content);
  execFileSync('git', ['add', '.'], { cwd: root });
  execFileSync('git', ['commit', '-qm', 'old violation'], { cwd: root });
  execFileSync('git', ['rm', '-q', path], { cwd: root });
  execFileSync('git', ['commit', '-qm', 'removed'], { cwd: root });
}

test('detects a session cookie removed from HEAD but still in an older commit (A7 closeout)', () => {
  const root = repo();
  try {
    // Synthetic signed value built at runtime, never a real session.
    const cookie = ['psc_auth_sid=s%3A', 'SyntheticSessionId0123456789abcd', '.', 'SyntheticSignature0123456789abcdefghijklm'].join('');
    commitThenRemove(root, 'out.txt', `Set-Cookie: ${cookie}; Path=/\n`);
    const findings = scanHistory(root);
    assert.ok(findings.some((finding) => finding.category === 'session-cookie' && finding.path === 'out.txt'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('detects a prohibited file name in an older commit, not only content', () => {
  const root = repo();
  try {
    commitThenRemove(root, 'store.sqlite', 'not really a database\n');
    const findings = scanHistory(root);
    assert.ok(findings.some((finding) => finding.category === 'database-file' && finding.path === 'store.sqlite'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('detects a sensitive path in an older reachable commit, not only HEAD', () => {
  const root = repo();
  try {
    const synthetic = ['C:', 'Users', 'synthetic-user', 'private'].join('\\');
    writeFileSync(join(root, 'old.txt'), `path: ${synthetic}\n`);
    execFileSync('git', ['add', '.'], { cwd: root });
    execFileSync('git', ['commit', '-qm', 'old violation'], { cwd: root });
    writeFileSync(join(root, 'old.txt'), 'clean now\n');
    execFileSync('git', ['add', '.'], { cwd: root });
    execFileSync('git', ['commit', '-qm', 'fix'], { cwd: root });
    const findings = scanHistory(root);
    assert.ok(findings.some((finding) => finding.category === 'absolute-user-path'));
    assert.ok(findings.some((finding) => finding.path === 'old.txt'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('detects a decoded signed session value stored apart from its cookie name in an older commit (A7 Task 2)', () => {
  const root = repo();
  try {
    // Synthetic decoded value ("s:" not "s%3A"), built at runtime.
    const value = ['s', ':', 'SyntheticSessionId0123456789abcd', '.', 'Synthetic+Signature/0123456789abcdefghij'].join('');
    commitThenRemove(root, 'state.json', `${JSON.stringify({ cookies: [{ name: 'psc_auth_sid', value }] }, null, 2)}\n`);
    const findings = scanHistory(root);
    assert.ok(findings.some((finding) => finding.category === 'session-cookie' && finding.path === 'state.json'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function removeBlob(root, spec) {
  const blob = execFileSync('git', ['rev-parse', spec], { cwd: root, encoding: 'utf8' }).trim();
  rmSync(join(root, '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
}

test('fails closed when git grep cannot read history, instead of reporting no match (A7 Task 2)', () => {
  const root = repo();
  try {
    removeBlob(root, 'HEAD:README.md');
    assert.throws(() => scanHistory(root), /scan failed/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CLI exits nonzero and does not claim a clean history when the scan fails (A7 Task 2)', () => {
  const root = repo();
  try {
    removeBlob(root, 'HEAD:README.md');
    const result = spawnSync(process.execPath, [resolve('scripts/check-publication-history.mjs'), root], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout, /no prohibited content/);
    assert.match(result.stderr, /publication-history: scan failed/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('detects a private-key marker in an older commit (pattern starting with dashes is not an option) (A7 Task 2)', () => {
  const root = repo();
  try {
    const marker = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
    commitThenRemove(root, 'old.txt', `${marker}\nsynthetic\n`);
    const findings = scanHistory(root);
    assert.ok(findings.some((finding) => finding.category === 'private-key-marker' && finding.path === 'old.txt'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

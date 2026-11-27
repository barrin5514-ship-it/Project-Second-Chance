import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

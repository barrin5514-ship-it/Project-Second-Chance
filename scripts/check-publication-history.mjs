#!/usr/bin/env node
/**
 * Scan all reachable Git history for publication-sensitive content.
 * Reports only commit/path/category; never prints a matched value.
 */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const POSIX_USER = ['/Users/', '[^/[:space:]]+/'].join('');
const RULES = [
  { id: 'absolute-user-path', re: '[A-Za-z]:[\\\\/]{1,2}Users[\\\\/]' },
  { id: 'posix-user-path', re: POSIX_USER },
  { id: 'private-key-marker', re: '-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----' },
  { id: 'aws-access-key', re: 'AKIA[0-9A-Z]{16}' },
  { id: 'github-token', re: 'gh[pousr]_[A-Za-z0-9_]{20,}' },
  { id: 'generic-secret-token', re: 'sk-[A-Za-z0-9]{20,}' },
];

function git(root, args, options = {}) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', ...options });
}

export function scanHistory(root) {
  const commits = git(root, ['rev-list', '--all']).split(/\r?\n/).filter(Boolean);
  const findings = [];
  for (const commit of commits) {
    for (const rule of RULES) {
      let output = '';
      try {
        output = git(root, ['grep', '-l', '-I', '-E', rule.re, commit, '--'], {
          stdio: ['ignore', 'pipe', 'ignore'],
        });
      } catch {
        continue;
      }
      for (const line of output.split(/\r?\n/).filter(Boolean)) {
        const path = line.slice(line.indexOf(':') + 1);
        findings.push({ commit, path, category: rule.id });
      }
    }
  }
  return findings;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ? resolve(process.argv[2]) : process.cwd();
  const findings = scanHistory(root);
  if (findings.length === 0) {
    console.log('publication-history: no prohibited content in reachable history.');
    process.exit(0);
  }
  for (const finding of findings) {
    console.error(`publication-history: ${finding.commit.slice(0, 12)}:${finding.path}: ${finding.category}`);
  }
  process.exit(1);
}

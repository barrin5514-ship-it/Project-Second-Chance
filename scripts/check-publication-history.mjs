#!/usr/bin/env node
/**
 * Scan all reachable Git history for publication-sensitive content.
 * Reports only commit/path/category; never prints a matched value.
 */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prohibitedPath } from './check-publication-safety.mjs';

const POSIX_USER = ['/Users/', '[^/[:space:]]+/'].join('');
const RULES = [
  { id: 'absolute-user-path', re: '[A-Za-z]:[\\\\/]{1,2}Users[\\\\/]' },
  { id: 'posix-user-path', re: POSIX_USER },
  { id: 'private-key-marker', re: '-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----' },
  { id: 'aws-access-key', re: 'AKIA[0-9A-Z]{16}' },
  { id: 'github-token', re: 'gh[pousr]_[A-Za-z0-9_]{20,}' },
  { id: 'generic-secret-token', re: 'sk-[A-Za-z0-9]{20,}' },
  // Same as the working-file check: signed express-session cookie values.
  {
    id: 'session-cookie',
    re: '(psc_auth_sid|connect[.]sid)=s(%3A|:)[A-Za-z0-9_-]{16,}|s%3A[A-Za-z0-9_-]{24,}[.][A-Za-z0-9%_-]{20,}|(^|[^A-Za-z0-9_])s:[A-Za-z0-9_-]{24,}[.][A-Za-z0-9+/_-]{20,}',
  },
];

function git(root, args, options = {}) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', ...options });
}

export function scanHistory(root) {
  const commits = git(root, ['rev-list', '--all']).split(/\r?\n/).filter(Boolean);
  const findings = [];
  for (const commit of commits) {
    // File names too: a database, key or runtime file is a finding by itself.
    const paths = git(root, ['ls-tree', '-r', '--name-only', commit]).split(/\r?\n/).filter(Boolean);
    for (const path of paths) {
      for (const { category } of prohibitedPath(path)) findings.push({ commit, path, category });
    }
    for (const rule of RULES) {
      let output = '';
      try {
        // -e: a pattern starting with "-" (the key marker) is not an option.
        output = git(root, ['grep', '-l', '-I', '-E', '-e', rule.re, commit, '--'], {
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (error) {
        // Exit 1 with no diagnostics is git grep's "no match". Anything else
        // (unreadable object, bad pattern, git missing) must not pass as clean.
        if (error.status === 1 && !String(error.stderr ?? '').trim()) continue;
        throw new Error(`publication-history: scan failed (git grep exit ${error.status ?? error.code}) at ${commit.slice(0, 12)} for ${rule.id}`);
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
  let findings;
  try {
    findings = scanHistory(root);
  } catch (error) {
    console.error(error.message.startsWith('publication-history: scan failed') ? error.message : 'publication-history: scan failed');
    process.exit(2);
  }
  if (findings.length === 0) {
    console.log('publication-history: no prohibited content in reachable history.');
    process.exit(0);
  }
  for (const finding of findings) {
    console.error(`publication-history: ${finding.commit.slice(0, 12)}:${finding.path}: ${finding.category}`);
  }
  process.exit(1);
}

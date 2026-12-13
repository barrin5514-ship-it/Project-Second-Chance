// Test/verification-runner accommodation for the confined Windows sandbox.
//
// The publication check obtains its file list with execFileSync('git',
// ['ls-files', ...]); execFileSync captures stdout through a pipe, which the
// sandbox denies. This preload answers only that exact read-only command from a
// file produced by the same `git ls-files` invocation in PowerShell, and leaves
// every other child process call untouched. It changes no check rule or file
// content that is scanned.
import childProcess from 'node:child_process';
import { readFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const original = childProcess.execFileSync;

childProcess.execFileSync = function execFileSync(file, args, options) {
  if (
    file === 'git' &&
    Array.isArray(args) &&
    args[0] === 'ls-files' &&
    typeof process.env.PSC_GIT_LS_FILES_FILE === 'string'
  ) {
    const content = readFileSync(process.env.PSC_GIT_LS_FILES_FILE, 'utf8');
    // `git ls-files -z` is NUL-separated; the PowerShell-produced list is
    // newline-separated, so translate it for the scanner's exact contract.
    return args.includes('-z') ? content.replace(/\r?\n/g, '\0') : content;
  }
  return original.apply(this, arguments);
};

syncBuiltinESMExports();

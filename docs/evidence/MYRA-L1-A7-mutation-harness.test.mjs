// Behavior tests for the A7 mutation harness classifier and argument parsing.
// Run: node --test docs/evidence/MYRA-L1-A7-mutation-harness.test.mjs
// Reports are synthetic vitest JSON shapes; no suite is run and no source is mutated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { KILLS, MUTATIONS, UNSUPPORTED, classify, failureKind, parseArgs } from './MYRA-L1-A7-mutation-harness.mjs';

const FILE = join(process.cwd(), 'apps/server/src/auth/sample.test.ts');
const KILL = { X1: ['sample\\.test\\.ts > intended'] };

function entry(fullName, status, failureMessages = []) {
  return { fullName, status, failureMessages };
}
function report(assertionResults, status = assertionResults.some((a) => a.status === 'failed') ? 'failed' : 'passed') {
  return { testResults: [{ name: FILE, status, assertionResults }] };
}
const exited = (status) => ({ status, signal: null });
const ASSERTION = 'AssertionError: expected true to be false';
const TIMEOUT = 'Error: Test timed out in 5000ms.';

test('a lone positional mutation id is selected when --out is absent', () => {
  assert.deepEqual([...parseArgs(['A1']).wanted], ['A1']);
  assert.deepEqual([...parseArgs(['A1', 'C2']).wanted], ['A1', 'C2']);
});

test('the --out value is not treated as a mutation id', () => {
  const parsed = parseArgs(['--out', 'r.json', 'A1']);
  assert.equal(parsed.outFile, 'r.json');
  assert.deepEqual([...parsed.wanted], ['A1']);
});

test('an empty successful report is INCONCLUSIVE, not SURVIVED', () => {
  assert.equal(classify('X1', { run: exited(0), report: { testResults: [] } }, KILL).outcome, 'INCONCLUSIVE');
  assert.equal(classify('X1', { run: exited(0), report: report([]) }, KILL).outcome, 'INCONCLUSIVE');
});

test('a run with every test passing is SURVIVED', () => {
  assert.equal(classify('X1', { run: exited(0), report: report([entry('intended', 'passed')]) }, KILL).outcome, 'SURVIVED');
});

test('an intended assertion failure alongside a timeout is INCONCLUSIVE', () => {
  const result = classify('X1', {
    run: exited(1),
    report: report([entry('intended', 'failed', [ASSERTION]), entry('other', 'failed', [TIMEOUT])]),
  }, KILL);
  assert.equal(result.outcome, 'INCONCLUSIVE');
});

test('an intended assertion failure alongside a non-assertion error is INCONCLUSIVE', () => {
  const result = classify('X1', {
    run: exited(1),
    report: report([entry('intended', 'failed', [ASSERTION]), entry('other', 'failed', ['TypeError: x is undefined'])]),
  }, KILL);
  assert.equal(result.outcome, 'INCONCLUSIVE');
});

test('an intended assertion failure with a crash exit code is INCONCLUSIVE', () => {
  const result = classify('X1', { run: exited(3221225477), report: report([entry('intended', 'failed', [ASSERTION])]) }, KILL);
  assert.equal(result.outcome, 'INCONCLUSIVE');
});

test('an intended assertion failure in a completed run is DETECTED', () => {
  const result = classify('X1', { run: exited(1), report: report([entry('intended', 'failed', [ASSERTION]), entry('other', 'passed')]) }, KILL);
  assert.equal(result.outcome, 'DETECTED');
});

test('only unrelated assertion failures are INCONCLUSIVE', () => {
  const result = classify('X1', { run: exited(1), report: report([entry('intended', 'passed'), entry('other', 'failed', [ASSERTION])]) }, KILL);
  assert.equal(result.outcome, 'INCONCLUSIVE');
});

test('a failing mutation with no mapping is INCONCLUSIVE', () => {
  const result = classify('X2', { run: exited(1), report: report([entry('intended', 'failed', [ASSERTION])]) }, KILL);
  assert.equal(result.outcome, 'INCONCLUSIVE');
});

test('every mutation has a KILLS mapping or an explicit unsupported reason', () => {
  const unmapped = MUTATIONS.map(([id]) => id).filter((id) => {
    const mapped = Array.isArray(KILLS[id]) && KILLS[id].length > 0;
    const unsupported = typeof UNSUPPORTED[id] === 'string' && UNSUPPORTED[id].length > 0;
    return mapped === unsupported; // exactly one of the two
  });
  assert.deepEqual(unmapped, []);
  assert.ok(Object.keys(KILLS).length > 0, 'KILLS must not be empty');
});

test('every KILLS pattern is a valid regular expression naming a test file', () => {
  for (const [id, patterns] of Object.entries(KILLS)) {
    for (const pattern of patterns) {
      assert.doesNotThrow(() => new RegExp(pattern), `${id}: ${pattern}`);
      assert.match(pattern, /\\\.test\\\.tsx? > /, `${id} pattern must anchor a test file: ${pattern}`);
    }
  }
});

test('Testing Library query and jest-dom matcher failures are assertion failures', () => {
  assert.equal(failureKind(['Error: Unable to find role="alert"\n\nIgnored nodes: ...']), 'assertion');
  assert.equal(failureKind(['Error: Unable to find an element with the text: Synthetic notice title.']), 'assertion');
  assert.equal(failureKind(['Error: expect(element).not.toBeInTheDocument()\n\nexpected document not to contain element']), 'assertion');
  assert.equal(failureKind(['AssertionError: expected 1 to be 2']), 'assertion');
});

test('crashes, type errors and timeouts are not assertion failures', () => {
  assert.equal(failureKind(['TypeError: Cannot read properties of undefined']), 'error');
  assert.equal(failureKind(['Error: connect ECONNREFUSED 127.0.0.1:3001']), 'error');
  assert.equal(failureKind(['Error: Test timed out in 5000ms.']), 'timeout');
  assert.equal(failureKind([]), 'error');
});

// --- runHarness: mutation application, restoration, --out and verdicts. ---
// Mutations point at a temporary file; the fake runner reads it, so a DETECTED
// result proves the mutated bytes were in place while the suites ran.
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { runHarness } from './MYRA-L1-A7-mutation-harness.mjs';

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'a7-harness-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = join(dir, 'control.ts');
  writeFileSync(target, 'const guard = true;\r\nexport default guard;\r\n');
  return { dir, target };
}
/** Fails "intended" on an assertion whenever the control has been mutated. */
function detectingRunner(target, calls = []) {
  return (suites) => {
    const mutated = readFileSync(target, 'utf8').includes('MUTATED');
    calls.push({ suites, mutated });
    const result = mutated ? entry('intended', 'failed', [ASSERTION]) : entry('intended', 'passed');
    return { run: exited(mutated ? 1 : 0), report: report([result]) };
  };
}
const passingRunner = () => ({ run: exited(0), report: report([entry('intended', 'passed')]) });
const quiet = () => undefined;

test('runHarness runs the suites against the mutated file and restores it byte for byte', (t) => {
  const { target } = sandbox(t);
  const before = readFileSync(target);
  const calls = [];
  const { results } = runHarness(['X1'], {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'const guard = false; // MUTATED']],
    kills: KILL, unsupported: {}, run: detectingRunner(target, calls), log: quiet,
  });
  assert.deepEqual(calls.map((c) => c.mutated), [false, true], 'baseline unmutated, then mutated');
  assert.equal(results[0].outcome, 'DETECTED');
  assert.ok(readFileSync(target).equals(before), 'source restored');
});

test('runHarness restores the file even when the suite runner throws', (t) => {
  const { target } = sandbox(t);
  const before = readFileSync(target);
  let call = 0;
  const run = (suites) => {
    if (call++ === 0) return passingRunner(suites);
    throw new Error('runner crashed');
  };
  assert.throws(() => runHarness(['X1'], {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: {}, run, log: quiet,
  }), /runner crashed/);
  assert.ok(readFileSync(target).equals(before));
});

test('runHarness writes the JSON report only when --out is given', (t) => {
  const { dir, target } = sandbox(t);
  const deps = {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: {}, run: detectingRunner(target), log: quiet,
  };
  const out = join(dir, 'report.json');
  runHarness(['X1'], deps);
  assert.equal(existsSync(out), false);
  runHarness(['--out', out, 'X1'], deps);
  const written = JSON.parse(readFileSync(out, 'utf8'));
  assert.deepEqual(written.summary, { DETECTED: 1 });
  assert.equal(written.results[0].id, 'X1');
});

test('runHarness refuses an unknown mutation id before running anything', (t) => {
  const { target } = sandbox(t);
  const calls = [];
  assert.throws(() => runHarness(['X1', 'NOPE'], {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: {}, run: detectingRunner(target, calls), log: quiet,
  }), /unknown mutation id.*NOPE/i);
  assert.equal(calls.length, 0);
});

test('--out without a file name is rejected', () => {
  assert.throws(() => parseArgs(['--out']), /--out requires a file/);
  assert.throws(() => parseArgs(['--out', '--discover']), /--out requires a file/);
});

// --- A7 Codex finding F1: each failure message is classified on its own. ---
const CLEANUP = 'TypeError: Cannot read properties of undefined (reading \'close\')';

test('an assertion plus a cleanup error in one test is an error, not an assertion', () => {
  assert.equal(failureKind([ASSERTION, CLEANUP]), 'error');
  assert.equal(failureKind([CLEANUP, ASSERTION]), 'error');
});

test('an assertion plus a timeout in one test is a timeout', () => {
  assert.equal(failureKind([ASSERTION, TIMEOUT]), 'timeout');
});

test('a message that is an error first and mentions an assertion later is an error', () => {
  assert.equal(failureKind(['TypeError: x is undefined\n    at run (a.ts:1:1)\nAssertionError: expected 1 to be 2']), 'error');
});

test('several assertion messages in one test are still an assertion', () => {
  assert.equal(failureKind([ASSERTION, 'Error: Unable to find role="alert"']), 'assertion');
});

test('an intended test failing on an assertion and a cleanup error is INCONCLUSIVE', () => {
  const result = classify('X1', { run: exited(1), report: report([entry('intended', 'failed', [ASSERTION, CLEANUP])]) }, KILL);
  assert.equal(result.outcome, 'INCONCLUSIVE');
  assert.equal(result.failed[0].kind, 'error');
});

// --- A7 Codex finding F2: unrecognized options are refused. ---
test('an unrecognized option is rejected', () => {
  assert.throws(() => parseArgs(['--typo']), /unknown option: --typo/);
  assert.throws(() => parseArgs(['A1', '-x']), /unknown option: -x/);
  assert.throws(() => parseArgs(['--out=r.json']), /unknown option: --out=r\.json/);
});

test('runHarness refuses an unrecognized option before any baseline or mutation runs', (t) => {
  const { target } = sandbox(t);
  const before = readFileSync(target);
  const calls = [];
  assert.throws(() => runHarness(['--typo'], {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: {}, run: detectingRunner(target, calls), log: quiet,
  }), /unknown option: --typo/);
  assert.equal(calls.length, 0);
  assert.ok(readFileSync(target).equals(before));
});

test('runHarness refuses a bare --out before any baseline or mutation runs', (t) => {
  const { target } = sandbox(t);
  const calls = [];
  assert.throws(() => runHarness(['X1', '--out'], {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: {}, run: detectingRunner(target, calls), log: quiet,
  }), /--out requires a file/);
  assert.equal(calls.length, 0);
});

test('a mapped mutation that survives contradicts its mapping and fails the run', (t) => {
  const { target } = sandbox(t);
  const { results, exitCode } = runHarness(['X1'], {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: {}, run: passingRunner, log: quiet,
  });
  assert.equal(results[0].outcome, 'SURVIVED');
  assert.equal(results[0].expected, 'DETECTED');
  assert.equal(results[0].consistent, false);
  assert.equal(exitCode, 1);
});

test('an unsupported mutation is expected to survive; matching outcomes exit 0', (t) => {
  const { target } = sandbox(t);
  const { results, exitCode } = runHarness(['X3'], {
    mutations: [['X3', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: { X3: 'no test targets it' }, run: passingRunner, log: quiet,
  });
  assert.equal(results[0].expected, 'SURVIVED');
  assert.equal(results[0].consistent, true);
  assert.equal(exitCode, 0);
});

test('an INCONCLUSIVE or NOT-APPLIED result fails the run', (t) => {
  const { target } = sandbox(t);
  const timedOut = () => ({ run: { status: null, signal: 'SIGTERM', error: { code: 'ETIMEDOUT' } }, report: null });
  let call = 0;
  const run = (suites) => (call++ === 0 ? passingRunner(suites) : timedOut());
  const inconclusive = runHarness(['X1'], {
    mutations: [['X1', target, ['suite'], 'guard removed', 'const guard = true;', 'MUTATED']],
    kills: KILL, unsupported: {}, run, log: quiet,
  });
  assert.equal(inconclusive.results[0].outcome, 'INCONCLUSIVE');
  assert.equal(inconclusive.exitCode, 1);
  const notApplied = runHarness(['X1'], {
    mutations: [['X1', target, ['suite'], 'absent', 'no such text', 'MUTATED']],
    kills: KILL, unsupported: {}, run: passingRunner, log: quiet,
  });
  assert.equal(notApplied.results[0].outcome, 'NOT-APPLIED');
  assert.equal(notApplied.exitCode, 1);
});

test('every KILLS and UNSUPPORTED key names a real mutation', () => {
  const ids = new Set(MUTATIONS.map(([id]) => id));
  assert.deepEqual(Object.keys(KILLS).filter((id) => !ids.has(id)), []);
  assert.deepEqual(Object.keys(UNSUPPORTED).filter((id) => !ids.has(id)), []);
  assert.equal(ids.size, MUTATIONS.length, 'mutation ids are unique');
});

#!/usr/bin/env node
/**
 * MYRA-L1 A7 targeted mutation harness (builder evidence, not a test suite).
 *
 * Run from the repository root on a clean tree:
 *   node docs/evidence/MYRA-L1-A7-mutation-harness.mjs [--discover] [--out file.json] [id ...]
 * Each mutation removes or weakens one A7 control, runs the related unit
 * suites with vitest (JSON reporter), and restores the file. The original
 * bytes are restored and compared after every run. Browser (Playwright) tests
 * are not run per mutation.
 *
 * Classification (A7 closeout correction; earlier runs counted ANY non-zero
 * exit as detected):
 *   DETECTED      the run completed (exit 1, a report that executed tests),
 *                 every failure is an assertion failure (AssertionError /
 *                 Testing Library element error), and at least one failing
 *                 test is listed in KILLS for that mutation.
 *   SURVIVED      the suites ran at least one test and every test passed.
 *   INCONCLUSIVE  timeout, crash, abnormal exit, suite/load error, missing or
 *                 empty report, any timeout/error failure (even alongside an
 *                 intended assertion), failures only in unrelated tests, or no
 *                 KILLS mapping. UNSUPPORTED lists mutations deliberately left
 *                 unmapped, with the reason.
 * --discover prints every failing test and its failure kind, to review KILLS.
 * Exit 0 only when every mapped mutation is DETECTED and every UNSUPPORTED one
 * SURVIVED; 1 when any result differs (listed as "not as expected"); 2 for an
 * unknown mutation id or option, a bare --out, or a restore failure. Each
 * failure message of a test is classified separately (A7 Codex F1).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const SERVER = ['apps/server/src/legal', 'apps/server/src/auth/passiveSessionCheck.test.ts'];
const AUTH_SUITES = ['apps/server/src/auth', 'apps/server/src/legal'];
const STORE = 'apps/server/src/auth/sessionStore.ts';
const AUTH_CONFIG = 'apps/server/src/auth/authConfig.ts';
const CONFIG_SUITES = ['apps/server/src/auth/authConfig.test.ts'];
const WEB = ['apps/web/src/legal', 'apps/web/src/account', 'apps/web/src/session'];
const AUTH = 'apps/server/src/auth/auth.ts';
const CLAIMS = 'apps/server/src/legal/claimSupport.ts';
const ROUTES = 'apps/server/src/legal/legalRoutes.ts';
const RETRIEVAL = 'apps/server/src/legal/retrievalService.ts';
const FIXTURES = 'apps/server/src/legal/e2eLegalFixtures.ts';
const CLIENT = 'apps/web/src/legal/legalClient.ts';
const PAGE = 'apps/web/src/legal/LegalPage.tsx';
const ACCOUNT = 'apps/web/src/account/accountClient.ts';
const SIGNAL = 'apps/web/src/session/sessionSignal.ts';

export const MUTATIONS = [
  ['A1', AUTH, SERVER, 'passive check keeps touching the session', 'req.session.touch = function keepExpiry() {\n        return this;\n      };', ''],
  ['A2', AUTH, SERVER, 'passive marker honored on any method', "req.method === 'GET' && ", ''],
  ['C1', CLAIMS, SERVER, 'served repository record not compared', 'if (input.servedVersion !== undefined && !sameRecord(', 'if (false && !sameRecord('],
  ['C2', CLAIMS, SERVER, 'cited source applicability not required', 'if (!applies(source, input.jurisdiction ?? source.jurisdiction, input.asOf)) {', 'if (false) {'],
  ['C3', CLAIMS, SERVER, 'same text under another claim id ignored', 'if (!sameId && related.claimText !== mapping.claimText) continue;', 'if (!sameId) continue;'],
  ['C4', CLAIMS, SERVER, 'record checksum not compared', '    served.checksum === known.checksum &&\n', ''],
  ['C5', CLAIMS, SERVER, 'record content not compared', '    served.content === known.content &&\n', ''],
  ['C6', CLAIMS, SERVER, 'record effective end not compared', '    served.effectiveTo === known.effectiveTo &&\n', ''],
  ['C7', CLAIMS, SERVER, 'record jurisdiction not compared', '    served.jurisdiction === known.jurisdiction &&\n', ''],
  ['R1', ROUTES, SERVER, 'claim need not be stated by its excerpt', 'excerpt.includes(assessment.approvedClaimText)', 'true'],
  ['R2', ROUTES, SERVER, 'empty claim id allowed', '    assessment.claimId.length > 0 &&\n', ''],
  ['R3', ROUTES, SERVER, 'oversized claim allowed', '    assessment.approvedClaimText.length <= 1000 &&\n', ''],
  ['R4', ROUTES, SERVER, 'malformed supported status passed on', "return assessment.status === 'supported' ? 'insufficient' : assessment.status;", 'return assessment.status;'],
  ['R5', ROUTES, SERVER, 'served repository not given to evaluator', '        servedVersion: (sourceVersionId) => service.sourceVersion(sourceVersionId),\n', ''],
  ['R6', ROUTES, SERVER, 'request jurisdiction not given to evaluator', '        jurisdiction: request.jurisdiction,\n        servedVersion', '        servedVersion'],
  ['S1', RETRIEVAL, SERVER, 'unrelated untrusted source relabels abstention', '      const lowerContent = source.content;', '      if (UNTRUSTED_INSTRUCTION.test(source.content)) { sawUntrusted = true; continue; }\n      const lowerContent = source.content;'],
  ['G1', FIXTURES, SERVER, 'fixture gate ignores no-key mode', "env['PSC_E2E_NO_KEY'] === '1' && ", ''],
  ['G2', FIXTURES, SERVER, 'fixture gate ignores isolated runtime', " && Boolean(env['PSC_RUNTIME_DIR'])", ''],
  ['W1', CLIENT, WEB, 'client accepts claim absent from excerpt', "match.excerpt.includes((match.claim as NonNullable<LegalMatch['claim']>).text)", 'true'],
  ['W2', CLIENT, WEB, 'client never sends passive marker', "...(options.passive === true ? { [SESSION_ACTIVITY_HEADER]: 'passive' } : {}),", ''],
  ['W3', PAGE, WEB, 'lifecycle checks not passive', '{ passive: true }', '{ passive: false }'],
  ['W4', PAGE, WEB, 'stalled session check not bounded', '      if (timedOut) {\n        reset();', '      if (false) {\n        reset();'],
  ['W5', PAGE, WEB, 'superseded stalled check clears result', '      if (timedOut && check !== latestCheck.current) return;\n', ''],
  ['W6', PAGE, WEB, 'stalled retrieval not reported', 'if (timedOut && requestSequence.current === sequence) {', 'if (false) {'],
  ['W7', PAGE, WEB, 'cross-tab signal not subscribed', 'const unsubscribe = subscribeSessionChange(sessionChangedElsewhere);', 'const unsubscribe = () => undefined;'],
  ['W8', PAGE, WEB, 'cross-tab signal keeps binding/pending request', "      setQuery('');\n      bind(null);\n      void reconcileSession();", "      setQuery('');\n      void reconcileSession();"],
  ['W9', PAGE, WEB, 'cross-tab signal keeps phrase', "      reset();\n      setQuery('');\n      bind(null);", '      reset();\n      bind(null);'],
  ['W10', PAGE, WEB, 'pagehide only withholds (R2 behavior)', "window.addEventListener('pagehide', leavePage);", "window.addEventListener('pagehide', withhold);"],
  ['W11', PAGE, WEB, 'pagehide keeps phrase', "        reset();\n        setQuery('');\n      });", '        reset();\n      });'],
  ['W12', ACCOUNT, WEB, 'successful sign-in not announced', 'if (!LOGIN_UNCHANGED.has(response.status)) announceSessionChange();', ''],
  ['W13', ACCOUNT, WEB, 'unknown sign-in outcome not announced', '    // The outcome is unknown, so other tabs must re-check.\n    announceSessionChange();', '    // The outcome is unknown, so other tabs must re-check.'],
  ['W14', ACCOUNT, WEB, 'sign-out not announced', '    announceSessionChange();\n  }\n}\n\nexport const accountClient', '  }\n}\n\nexport const accountClient'],
  ['W15', SIGNAL, WEB, 'listener accepts any message', 'if (event.data === MESSAGE) listener();', 'listener();'],
  // A7 closeout F1/F2 controls.
  ['A3', STORE, AUTH_SUITES, 'store reports the serialized (stale) expiry', 'parsed.cookie.expires = new Date(row.expires_at);', "if (typeof parsed.cookie.expires === 'string') parsed.cookie.expires = new Date(parsed.cookie.expires);"],
  ['A4', STORE, AUTH_SUITES, 'touch may lower the stored expiry', 'SET expires_at = MAX(expires_at, ?) WHERE', 'SET expires_at = ? WHERE'],
  ['A5', AUTH, AUTH_SUITES, 'passive checks use the rolling session (re-send cookie)', '(isPassiveCheck(req) ? passiveSession : activeSession)(req, res, next);', 'activeSession(req, res, next);'],
  ['G3', AUTH_CONFIG, CONFIG_SUITES, 'idle override honored outside isolated E2E', "if (env['PSC_E2E_NO_KEY'] !== '1' || !env['PSC_RUNTIME_DIR']) {", 'if (false) {'],
  ['G4', AUTH_CONFIG, CONFIG_SUITES, 'idle override not bounded', 'if (value < 1_000 || value > 600_000) {', 'if (false) {'],
];

/**
 * Tests that target each control (regex over "path > full test name"). A
 * mutation counts as DETECTED only when one of these fails on an assertion.
 * Missing entry = INCONCLUSIVE (unmapped).
 */
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Pattern for one test: "<file> > <describe ...> <name>"; the name is a suffix. */
const kill = (file, name) => `${escape(`${file} > `)}.*${escape(name)}$`;
const PASSIVE_T = 'apps/server/src/auth/passiveSessionCheck.test.ts';
const STORE_T = 'apps/server/src/auth/sessionStore.test.ts';
const CONFIG_T = 'apps/server/src/auth/authConfig.test.ts';
const INTEGRITY_T = 'apps/server/src/legal/evidenceIntegrity.a7.test.ts';
const FIXTURES_T = 'apps/server/src/legal/e2eLegalFixtures.test.ts';
const PAGE_T = 'apps/web/src/legal/LegalPage.a7.test.tsx';
const ACCOUNT_T = 'apps/web/src/account/accountClient.a7.test.ts';

// Mapped from a full --discover run (2026-11-29): each entry is a test that
// failed under that mutation AND whose name states the mutated control.
export const KILLS = {
  A1: [kill(PASSIVE_T, 'does not extend the stored expiry through passive checks (server side, no cookie jar)')],
  C1: [
    kill(INTEGRITY_T, 'withholds when a mapped source differs between the evaluator and the repository'),
    kill(INTEGRITY_T, 'withholds when a mapped, non-retrieved source is missing from the served repository'),
  ],
  C2: [
    kill(INTEGRITY_T, 'withholds for another jurisdiction'),
    kill(INTEGRITY_T, 'withholds for a date before the cited source applies'),
  ],
  C3: [kill(INTEGRITY_T, 'withholds a claim contradicted under another claim id with the same text')],
  C6: [kill(INTEGRITY_T, 'withholds when the served corpus has an applicable contradiction the evaluator thinks expired')],
  C7: [kill(INTEGRITY_T, 'withholds when the served corpus has an applicable contradiction the evaluator places in another jurisdiction')],
  R1: [kill(INTEGRITY_T, 'never sends a supported claim with claim text the excerpt does not state')],
  R2: [kill(INTEGRITY_T, 'never sends a supported claim with an empty claim id')],
  R4: [
    kill(INTEGRITY_T, 'never sends a supported claim with an empty claim id'),
    kill(INTEGRITY_T, 'never sends a supported claim with empty claim text'),
    kill(INTEGRITY_T, 'never sends a supported claim with claim text the excerpt does not state'),
    kill(INTEGRITY_T, 'never sends a supported claim with an oversized claim'),
  ],
  R5: [
    kill(INTEGRITY_T, 'withholds when a mapped source differs between the evaluator and the repository'),
    kill(INTEGRITY_T, 'withholds when a mapped, non-retrieved source is missing from the served repository'),
  ],
  S1: [kill(INTEGRITY_T, 'keeps an unrelated untrusted source from relabelling a no-match abstention')],
  G1: [
    kill(FIXTURES_T, 'is disabled without the no-key mode'),
    kill(FIXTURES_T, 'is disabled with a non-exact no-key value'),
  ],
  G2: [
    kill(FIXTURES_T, 'is disabled without an isolated runtime'),
    kill(FIXTURES_T, 'is disabled with an empty runtime path'),
  ],
  W1: [kill(PAGE_T, 'refuses a supported claim whose text is not in the cited excerpt')],
  W2: [kill(PAGE_T, 'marks lifecycle checks passive and leaves the search’s own checks active')],
  W3: [kill(PAGE_T, 'marks lifecycle checks passive and leaves the search’s own checks active')],
  W4: [
    kill(PAGE_T, 'clears the result when a background session check stalls past its bound'),
    kill(PAGE_T, 'still clears the result when the newest check is the one that stalls'),
  ],
  W5: [kill(PAGE_T, 'keeps a result a newer check confirmed when an older, superseded check later times out')],
  W6: [kill(PAGE_T, 'reports a stalled retrieval as unavailable and re-enables searching')],
  W7: [
    kill(PAGE_T, 'clears the result and phrase when another tab signals a session change, without focus'),
    kill(PAGE_T, 'aborts a pending retrieval when another tab signals a session change'),
  ],
  W8: [kill(PAGE_T, 'lets the new session search at once, before the signalled re-check answers')],
  W9: [kill(PAGE_T, 'clears the result and phrase when another tab signals a session change, without focus')],
  W10: [kill(PAGE_T, 'clears the result and the phrase synchronously when the page is hidden for navigation')],
  W11: [kill(PAGE_T, 'clears the result and the phrase synchronously when the page is hidden for navigation')],
  W12: [kill(ACCOUNT_T, 'signals after a successful sign-in')],
  W13: [kill(ACCOUNT_T, 'signals when the sign-in request fails without any answer')],
  W14: [kill(ACCOUNT_T, 'signals after a sign-out attempt, even when its answer is unclear')],
  A3: [kill(STORE_T, 'reports the touched expiry, not the one serialized at the last save')],
  A4: [
    kill(STORE_T, 'never lets a touch carrying an older expiry shorten the stored one'),
    kill(PASSIVE_T, 'does not let an overlapping passive check undo concurrent real activity'),
  ],
  A5: [kill(PASSIVE_T, 'does not answer a passive check with a cookie that rewrites the browser expiry')],
  G3: [kill(CONFIG_T, 'refuses the override outside isolated no-key E2E mode')],
  G4: [kill(CONFIG_T, 'rejects malformed or out-of-range lifetimes')],
};

/** Mutations with no test that can be shown to target them, with the reason. */
export const UNSUPPORTED = {
  A2: 'survived the 2026-11-29 discovery run: no unit test sends a passive marker on a non-GET request',
  C4: 'survived the 2026-11-29 discovery run: no test serves a record differing only in checksum',
  C5: 'survived the 2026-11-29 discovery run: no test serves a record differing only in content',
  R3: 'survived the 2026-11-29 discovery run: the oversized-claim test is also rejected by the excerpt check',
  R6: 'survived the 2026-11-29 discovery run: no test makes the request jurisdiction differ from the evaluator default',
  W15: 'survived the 2026-11-29 discovery run: no test posts a foreign message on the session channel',
};

const RUN_TIMEOUT_MS = 10 * 60 * 1000;
const VITEST = join('node_modules', 'vitest', 'vitest.mjs');

function messageKind(message) {
  // Vitest reports a test timeout in JSON as a bare STACK_TRACE_ERROR stack.
  if (/\b(Test|Hook) timed out\b|^Error: STACK_TRACE_ERROR\b/im.test(message)) return 'timeout';
  // Vitest's JSON drops the error class for Testing Library queries
  // ("Error: Unable to find ...") and jest-dom matchers ("Error: expect(...").
  // Only the message's own (first-line) error counts, not a later line.
  if (/^(AssertionError|TestingLibraryElementError)\b|^Error: (Unable to find |expect\()/.test(message)) return 'assertion';
  return 'error';
}

/**
 * Classifies every failure message of a test on its own (A7 Codex F1): one
 * assertion does not excuse a cleanup or other error in the same test.
 */
export function failureKind(messages) {
  const kinds = (messages ?? []).map((message) => messageKind(String(message)));
  if (kinds.length === 0) return 'error';
  if (kinds.includes('timeout')) return 'timeout';
  return kinds.every((kind) => kind === 'assertion') ? 'assertion' : 'error';
}

function runSuites(suites) {
  const out = join(tmpdir(), `a7-mutation-${process.pid}-${Date.now()}.json`);
  // No shell: a timeout then ends vitest itself rather than only a wrapper.
  const run = spawnSync(process.execPath, [VITEST, 'run', '--reporter=json', `--outputFile=${out}`, ...suites], {
    encoding: 'utf8',
    timeout: RUN_TIMEOUT_MS,
    windowsHide: true,
  });
  let report = null;
  try {
    if (existsSync(out)) report = JSON.parse(readFileSync(out, 'utf8'));
  } catch {
    report = null;
  } finally {
    rmSync(out, { force: true });
  }
  return { run, report };
}

export function classify(id, { run, report }, kills = KILLS) {
  if (run.error?.code === 'ETIMEDOUT' || run.signal) return { outcome: 'INCONCLUSIVE', reason: 'timeout' };
  if (run.error) return { outcome: 'INCONCLUSIVE', reason: `spawn error ${run.error.code ?? ''}`.trim() };
  if (report === null || !Array.isArray(report.testResults)) {
    return { outcome: 'INCONCLUSIVE', reason: `no report (exit ${run.status}): crash or infrastructure` };
  }
  const failed = [];
  const suiteErrors = [];
  let passed = 0;
  for (const file of report.testResults) {
    const path = relative(process.cwd(), file.name).replaceAll('\\', '/');
    const assertions = file.assertionResults ?? [];
    const failures = assertions.filter((entry) => entry.status === 'failed');
    passed += assertions.filter((entry) => entry.status === 'passed').length;
    if (file.status === 'failed' && failures.length === 0) suiteErrors.push(path);
    for (const entry of failures) {
      const first = (entry.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 160);
      failed.push({ test: `${path} > ${entry.fullName}`, kind: failureKind(entry.failureMessages), first });
    }
  }
  const detail = { failed, suiteErrors };
  // A report that ran no test proves nothing either way.
  if (passed + failed.length === 0) return { outcome: 'INCONCLUSIVE', reason: 'report executed no tests', ...detail };
  if (run.status === 0 && failed.length === 0 && suiteErrors.length === 0) return { outcome: 'SURVIVED', ...detail };
  if (suiteErrors.length > 0) return { outcome: 'INCONCLUSIVE', reason: 'suite/load error', ...detail };
  // Vitest exits 1 when tests fail; any other code is a crash or infrastructure fault.
  if (run.status !== 1) return { outcome: 'INCONCLUSIVE', reason: `abnormal exit ${run.status}`, ...detail };
  // A timeout or error anywhere means the run did not complete cleanly.
  if (failed.some((entry) => entry.kind !== 'assertion')) {
    return { outcome: 'INCONCLUSIVE', reason: 'a test failed by timeout or error', ...detail };
  }
  const patterns = kills[id];
  if (patterns === undefined) return { outcome: 'INCONCLUSIVE', reason: 'no KILLS mapping', ...detail };
  const intended = failed.filter((entry) => patterns.some((pattern) => new RegExp(pattern).test(entry.test)));
  if (intended.length > 0) return { outcome: 'DETECTED', ...detail };
  if (failed.length > 0) return { outcome: 'INCONCLUSIVE', reason: 'only unrelated tests failed', ...detail };
  return { outcome: 'INCONCLUSIVE', reason: `exit ${run.status} without a failed test`, ...detail };
}

export function parseArgs(args) {
  const discover = args.includes('--discover');
  const outIndex = args.indexOf('--out');
  const outFile = outIndex >= 0 ? args[outIndex + 1] : null;
  if (outIndex >= 0 && (outFile === undefined || outFile.startsWith('--'))) throw new Error('--out requires a file name');
  // An ignored typo would leave the selection empty, which means every mutation (A7 Codex F2).
  const unknown = args.filter((arg, index) => arg.startsWith('-') && arg !== '--discover' && arg !== '--out' && (outIndex < 0 || index !== outIndex + 1));
  if (unknown.length > 0) throw new Error(`unknown option: ${unknown.join(', ')}`);
  const wanted = new Set(args.filter((arg, index) => !arg.startsWith('--') && (outIndex < 0 || index !== outIndex + 1)));
  return { discover, outFile, wanted };
}

/**
 * Runs the selected mutations. `deps` lets the tests substitute the mutation
 * table and the suite runner; the CLI uses the real ones.
 */
export function runHarness(args, deps = {}) {
  const { mutations = MUTATIONS, kills = KILLS, unsupported = UNSUPPORTED, run: runner = runSuites, log = console.log } = deps;
  const { discover, outFile, wanted } = parseArgs(args);
  const known = new Set(mutations.map(([id]) => id));
  const unknown = [...wanted].filter((id) => !known.has(id));
  if (unknown.length > 0) throw new Error(`unknown mutation id: ${unknown.join(', ')}`);
  const results = [];
  // Baseline: each suite set must pass unmutated, or a failure under a mutation
  // proves nothing. A failing baseline makes that set's mutations INCONCLUSIVE.
  const baseline = new Map();
  function baselineFor(suites) {
    const key = suites.join(' ');
    if (!baseline.has(key)) {
      const outcome = classify('<baseline>', runner(suites), kills);
      baseline.set(key, outcome);
      log(`baseline\t${outcome.outcome}${outcome.reason ? ` (${outcome.reason})` : ''}\t${key}`);
      for (const entry of outcome.failed ?? []) log(`    [${entry.kind}] ${entry.test}`);
    }
    return baseline.get(key);
  }
  for (const [id, file, suites, label, from, to] of mutations) {
    if (wanted.size > 0 && !wanted.has(id)) continue;
    if (baselineFor(suites).outcome !== 'SURVIVED') {
      results.push({ id, label, outcome: 'INCONCLUSIVE', reason: 'baseline does not pass unmutated' });
      log(`${id}\tINCONCLUSIVE (baseline does not pass unmutated)\t${label}`);
      continue;
    }
    const original = readFileSync(file);
    const text = original.toString('utf8');
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const needle = from.replaceAll('\n', eol);
    const count = text.split(needle).length - 1;
    if (count !== 1) {
      results.push({ id, label, outcome: 'NOT-APPLIED', reason: `pattern found ${count} times` });
      log(`${id}\tNOT-APPLIED\t${label}`);
      continue;
    }
    writeFileSync(file, text.replace(needle, to.replaceAll('\n', eol)));
    let outcome;
    try {
      outcome = classify(id, runner(suites), kills);
    } finally {
      writeFileSync(file, original);
    }
    if (!readFileSync(file).equals(original)) throw new Error(`restore failed for ${file}`);
    results.push({ id, label, ...outcome });
    log(`${id}\t${outcome.outcome}${outcome.reason ? ` (${outcome.reason})` : ''}\t${label}`);
    if (discover) for (const entry of outcome.failed ?? []) log(`    [${entry.kind}] ${entry.test}\n        ${entry.first}`);
  }
  // A mapped mutation must be DETECTED and an unsupported one must SURVIVE;
  // anything else (including INCONCLUSIVE and NOT-APPLIED) fails the run.
  for (const result of results) {
    result.expected = kills[result.id] !== undefined ? 'DETECTED' : unsupported[result.id] !== undefined ? 'SURVIVED' : null;
    result.consistent = result.outcome === result.expected;
  }
  const summary = results.reduce((counts, { outcome }) => ({ ...counts, [outcome]: (counts[outcome] ?? 0) + 1 }), {});
  const inconsistent = results.filter((result) => !result.consistent).map(({ id }) => id);
  log(JSON.stringify(summary));
  if (inconsistent.length > 0) log(`not as expected: ${inconsistent.join(', ')}`);
  if (outFile) writeFileSync(outFile, `${JSON.stringify({ summary, inconsistent, results }, null, 2)}\n`);
  return { summary, results, exitCode: inconsistent.length > 0 ? 1 : 0 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = runHarness(process.argv.slice(2)).exitCode;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

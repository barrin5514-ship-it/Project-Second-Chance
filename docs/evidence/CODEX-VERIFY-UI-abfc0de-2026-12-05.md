# Independent frontend verification — 2026-12-05

**Verdict: CHANGES_REQUIRED.** The required automated behavior suite passes, but source inspection identifies a blocking failure-message honesty defect after an ambiguous deletion attempt.

## Snapshot and scope

- Independent verifier: Codex; no builder implementation or Claude review is claimed.
- Exact detached HEAD: `abfc0de85527ea572aaed8746232ad9ca063ab97` (`feat(account): accessible OD-61 account deletion confirmation`). Parent: `a842031c2bd771511fde29464c20f081b503374a`.
- Used only the assigned verification worktree. Initial tracked working tree was clean; `.pw-browsers/` was already untracked. No checkout, switch, commit, staging, Git metadata writes, push, merge, deployment or migration was performed.
- No application, test, configuration, package or browser-artifact edits were made. The requested build generated ignored build output. Only this report and its sibling checks log were added as evidence.
- Environment: Node `v26.13.0`, npm `11.20.0`, Vitest `4.1.12`, Vite `6.4.6`; existing installed dependencies were used without installation.

## Required commands

Each command ran exactly once, in the requested order, with each process finishing before the next command began. Durations below are measured wall time around command execution/output capture.

| Command | Exit code | Observed count/result | Duration |
| --- | ---: | --- | ---: |
| `npm.cmd run typecheck` | 0 | No TypeScript diagnostics | 17.200 s |
| `npx.cmd vitest run --no-cache` | 0 | 97/97 test files passed; 1,487/1,487 tests passed | 252.282 s |
| `npm.cmd run build` | 0 | 135 modules transformed; build succeeded | 4.625 s |
| `node scripts/check-publication-safety.mjs` | 1 | One finding, exclusively in the pre-existing injected browser artifact | 5.066 s |

Vitest reported its internal duration as 243.51 s. No pool override was supplied: the default forks pool and committed project configuration were used. No Playwright or browser suite ran. Node emitted experimental localStorage warnings. Vite warned that `myraConversationClient.ts` is both dynamically and statically imported, so the dynamic import does not create a separate chunk. Neither warning changed the corresponding successful exit code.

Publication finding: `.pw-browsers/chromium_headless_shell-1255/chrome-headless-shell-win64/locales/nl.pak`, category `generic-secret-token`. **This was the only finding. It belongs to the injected artifact that predates this commit, not to this commit. I did not delete or alter `.pw-browsers`.** The publication check did not pass; its artifact-only failure is recorded separately from the frontend defect. No publication was attempted.

Raw captured shell output is in [CODEX-VERIFY-UI-abfc0de-2026-12-05-checks.txt](CODEX-VERIFY-UI-abfc0de-2026-12-05-checks.txt). Encoding was normalized to UTF-8 and absolute worktree paths were replaced with `<verification-worktree>` to follow the evidence-integrity policy. Exit codes, totals, durations, warning content and scanner findings were preserved.

## Blocking finding: an ambiguous attempt can become a false assurance

**High priority — `apps/web/src/account/AccountDeletionSection.tsx:36-45, 148-162`.**

The first deletion POST can act on the server while its response is lost. The catch correctly displays the unconfirmed-outcome message and keeps the same request ID. However, a retry always starts with reauthentication. If that retry fails with 403, a network error, 429 or another reauthentication failure, `failureMessage` says **“Nothing was deleted.”** It receives only the current step/error, without remembering the preceding ambiguous deletion attempt. Access may already have been removed by that earlier request. A later 400/403/429 deletion response can similarly overwrite the uncertainty. Those responses cannot establish what happened during the earlier attempt.

Reproduction by inspected control flow: confirm deletion -> deletion POST acts but times out -> see unconfirmed status -> enter the password again and retry -> reauthentication rejects -> see “Nothing was deleted.” This is a source-derived finding, not an additional executed reproduction test. The existing lost-answer test covers retry success only, and the rejected-password test covers a first attempt only.

Required correction: preserve uncertainty after any potentially acted-on deletion attempt, across retry failures; add behavior tests for ambiguous deletion followed by rejected/unreachable/rate-limited reauthentication. The still-visible “Cancel and keep my account” button after an ambiguous submission also cannot promise to keep an account whose deletion may already be underway. It closes the dialog, rather than cancelling a server request, but its assurance should respect that same uncertainty.

## Claim-by-claim verification

### a. Accessibility

The dialog has `role="dialog"`, `aria-modal="true"`, a heading referenced by `aria-labelledby`, and a consequences list referenced by `aria-describedby`. The password receives focus on opening. Escape and Cancel close the idle dialog and restore focus to its opener. Keydown handling wraps forward/reverse Tab between enabled focusable controls. Password and DELETE fields have associated labels; local invalid password, confirmation and acknowledgement branches set `aria-invalid`. Progress and accepted status use `role="status"` with `aria-live="polite"`; errors use `role="alert"`. Accepted status receives heading focus.

The tests genuinely exercise opening/focus, 12 forward and 12 reverse Tab operations, Escape/Cancel focus restoration, invalid DELETE feedback, asynchronous sending progress, and result focus. Name/description/modal/type/invalid attributes are DOM assertions. The suite does not demonstrate an actual screen reader announcing those regions. The test named as requiring a password does not actually submit with an empty password, and the password/acknowledgement invalid attributes are not each asserted; those branches are source-inspected rather than independently behavior-covered. Busy-stage Escape/Cancel is deliberately disabled; the tested dismissal claim is for idle confirmation. No live-browser accessibility certification is claimed.

### b. Safety

Deletion has no mount-time or voice trigger. Explicit form submission must pass nonempty password, exact case-sensitive DELETE, acknowledgement and CSRF readiness checks. `crypto.randomUUID()` creates a v4 request ID when opening the confirmation. The same ref is reused on retries while that confirmation remains open. `await client.reauthenticate(...)` precedes `requestDeletion(...)`; the invocation-order assertion and UUID-pattern assertion exercise this behavior, and the retry test compares both IDs.

The fetch client sends `mode: "immediate"`, `confirmText: "DELETE"`, `acknowledgeConsequences: true`, password and deletionRequestId. There is no recovery/undo/cancel-request API or corresponding account UI. The pre-submission Cancel control closes the confirmation; it does not cancel an accepted request. Its ambiguous-outcome wording problem is included in the blocking finding above.

### c. Honesty

The accepted-result UI explicitly says “requested, not yet completed,” describes seven calendar days as a maximum rather than a verified result, and states backup retention limits are unverified. It does not assert verified erasure or compliance. Returned timestamps and request reference are displayed; password state is cleared on success/failure and no failure message interpolates the password or raw server error body. Existing tests exercise these result statements, password clearing/non-echoing and an initially lost answer.

**This claim fails overall** because retry failure messages can falsely say nothing was deleted, as detailed above. Passing tests do not cover that sequence.

### d. Browser voice and Myra preservation

The confirmation uses the existing `useBrowserSpeech` and `BrowserSpeechNote`. Its button and accessible description identify browser read-aloud, not Myra; the existing note accurately discloses that the browser may use a remote synthesis voice. No device-local-only synthesis guarantee is inferred. The spoken text is a fixed consequences/instructions string and does not include entered credentials. Speech is disabled/refused while Myra speaks. Escape/Cancel calls `speech.stop()`; accepted deletion unmounts the section and existing hook cleanup cancels its utterance.

Tests use fake speech to exercise the spoken content, no password inclusion, explicit start/stop, Myra blocking and Escape cancellation. No real synthesis/provider session ran.

`PageGuidance` retains `/account`, `/cases`, `/legal` and the general fallback, with unchanged route selection, steps and controls. Its account intro retains the entire prior sentence and appends the manual/permanent/no-recovery/Myra-cannot-delete explanation. `main.tsx` still wraps account/cases/legal pages with the sitewide dock. Read-only diff confirms `MyraSitewideDock`, its tests, `voiceCommands` and its tests, and shared voice files are unchanged. The delete/refuse regex and manual-control refusal remain intact. Their committed test files, plus PageGuidance tests, are included in the 97 passing files by the committed Vitest web include patterns.

### e. Assertion and diff integrity

Read-only `git diff` against `a842031` shows nine changed files, 976 additions and eight replaced/deleted lines. No existing test assertion was weakened or removed. Both deletion test files are new; `PageGuidance.test.tsx` only adds a test.

For precision, changes beyond the reworded guidance line include these edits to existing lines: `AccountPage` widens its props/destructuring with the injectable deletion client, and its signed-out form condition gains `deletion === null` so accepted deletion shows the result instead. These are intentional behavior additions, not assertion removals. `accountClient.ts` exports `JsonBody`, `AccountResponse`, `fail` and `postJson`, adds a helper comment, and widens the POST body type from string values to string-or-boolean values. Existing helper behavior is preserved. Account CSS is append-only. The only rewritten existing guidance text is the extended account intro.

### f. Request/response contract

Against the backend contract supplied in this verification assignment: reauthentication uses `POST /api/auth/reauthenticate` with exactly `{password}`, and accepts the documented 204 empty response. The client accepts other successful HTTP statuses too; it does not enforce an exact 204. Deletion uses `POST /api/account/deletion` with all five specified fields, JSON content type, `x-csrf-token`, same-origin credentials and no-store caching. The client validates and returns all specified lifecycle fields: deletionRequestId, mode, state, requestedAt, recoverBy, permanentDeletionAt, backupExpiresBy and backupCleanup. Nullable timestamps are supported. Fetch-mock tests exercise the exact payload and returned lifecycle and reject a missing-field lifecycle body.

Lifecycle validation checks basic string/null shapes; it does not validate timestamp syntax, returned UUID, state enums or equality to the sent ID. The expected immediate/deleting response shape works. No separate OD-61/backend deletion contract document was found in this snapshot; the supplied assignment is the contract source used here.

**Known integration limitation, not a defect attributed to this commit:** this branch has no backend account deletion or reauthentication routes, so this flow cannot be exercised end to end here. Frontend mocks and source inspection do not establish backend behavior, backup cleanup or deletion completion.

## Dependency inventory and limits

Committed implementation inventory: `AccountDeletionSection.tsx`, `accountDeletionClient.ts`, `AccountPage.tsx`, `accountClient.ts`, `account.css`, and `myra/PageGuidance.tsx` under `apps/web/src`. Required new/extended tests: `AccountDeletion.test.tsx`, `accountDeletionClient.test.ts`, `myra/PageGuidance.test.tsx`. Source dependencies include existing `voice/browserSpeech.ts`, `voice/BrowserSpeechNote.tsx`, `session/sessionSignal.ts`, route mounting, and React. Test dependencies include existing `voice/fakeSpeech.testutil.ts`, Testing Library/user-event/jest-dom, jsdom, Vitest configuration, `tests/setup.ts`, TypeScript/Vite configuration, `package.json`, lockfile and installed dependencies. These were present without an uncommitted source/test overlay. The injected browser artifact was not used by these checks.

No required command was skipped or rerun. Playwright/browser suites, live backend integration, historical publication scanning, publication-scanner self-tests and TDD RED reconstruction were not run; they were outside this explicitly bounded command assignment. No existing history, approval or risk gate is closed by this report. Correct the honesty defect in a new checkpoint and independently verify that checkpoint before a PASS decision.

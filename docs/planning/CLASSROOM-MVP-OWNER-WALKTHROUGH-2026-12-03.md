# Classroom MVP owner walkthrough and startup guide (2026-12-03)

Status: synthetic-only, local, nonpublic. Owner hands-on evaluation draft. This is not production readiness or final classroom acceptance. Accepted baseline: backend `4c60089`, UI `4843b34`, frozen fallback `e6a4316`. Optional mocked preview: Myra UI `70f2865`.

Do not use real documents, real personal information, owner runtime data, production keys, live providers or external vendor services.

## 1. Start the accepted baseline (primary)

Open two PowerShell windows.

### Window A — backend (`4c60089`)

```powershell
$backend = '<accepted-backend-worktree>'
$runtime = Join-Path $env:TEMP ('psc-owner-classroom-' + [guid]::NewGuid().ToString('N'))
$env:PSC_RUNTIME_DIR = $runtime
$env:PSC_E2E_NO_KEY = '1'
$env:PSC_EXTRACTION_ENABLED = '1'
$env:PORT = '3001'
Push-Location $backend
npm.cmd run dev:api
```

Leave this window running. Expected: local API on `http://127.0.0.1:3001`, synthetic/no-provider mode.

### Window B — UI (`4843b34`)

```powershell
$ui = '<accepted-ui-baseline-worktree>'
Push-Location $ui
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/`.

### Stop/cleanup

Stop both servers with `Ctrl+C`; verify ports 3001 and 5173 are free; remove the isolated `$runtime` directory after the walkthrough. Never point `PSC_RUNTIME_DIR` at owner data.

## 2. Owner hands-on walkthrough

Use fictional data only.

1. **Account** — open `/account`; create a fictional `@example.test` account; sign in.
2. **Synthetic document** — open `/cases`; create a fictional case; upload a small synthetic PDF (create a simple fictional notice; never a real personal document).
3. **Review extracted context** — open `/dashboard/live`; select the case/document; run local document review; inspect provenance; confirm or correct one field. Confirm the correction/confirmation is visible and attributed.
4. **Manual detail** — add a fictional manual detail; edit/confirm it; confirm it is labelled as provided by you; stop using it if desired.
5. **Employment notice** — open Employment notice; use the synthetic sample/live case; review/confirm a detail; read the plain-language summary. Open the draft; verify Copy draft is disabled until the review acknowledgement is checked. Confirm there is **no send/file/submit** control.
6. **Court help** — open Court records help; search a fictional name (for example Rivera); note ambiguous possible matches are explicitly selected for the session only/not attached. Use the guided official lookup fallback. Do not describe results as live court data.
7. **Privacy** — open Privacy; confirm AI sharing is Off with no enable control; read local encrypted storage and `/cases` deletion information. Do not claim backup/recovery is connected.
8. **Synthetic legal information** — open `/legal`; search `notice copy` in Georgia; verify source authority/version, synthetic URL label and SYNTHETIC DEMONSTRATION SOURCE. Review uncertainty/abstention behavior.
9. **Accessibility/responsiveness** — keyboard-only: tab through controls, open menus, submit forms, verify visible focus. If feasible, narrow the window to a mobile width and check no horizontal scrolling. Reduce motion at OS/browser level and verify no essential content is lost.
10. **Consent/context** — where Myra guidance is available, verify permission is explicit and revocable; with permission off, confirm document details are not used.

## 3. Optional mocked Myra conversation preview

Use a separate UI worktree at `70f2865`; do not replace the accepted baseline. The accepted backend can remain running.

```powershell
$preview = '<optional-myra-preview-worktree>'
Push-Location $preview
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/myra`; choose the simulated conversation preview.

- The preview must display a clear **simulated/no-AI-provider/messages-not-sent** notice.
- Verify consent/context copy does not claim the preview read confirmed details.
- Send a synthetic question; observe loading then a scripted reply.
- Ask an eligibility/deadline/outcome question; verify a labelled **safe fallback** with no invented citation.
- Verify keyboard send, focus return, single-line question behavior, 320/375 responsiveness and reduced-motion handling.
- Stop the preview and return to the accepted baseline if anything fails. The optional preview must never be the sole Friday demonstration.

## 4. Owner evaluation checklist

Mark each item:

- [ ] Synthetic account/case/document flow works.
- [ ] Extraction review shows provenance; confirm/correct works.
- [ ] Employment guidance is understandable; draft is copy-only; no send/file.
- [ ] Court fallback is clearly synthetic/manual lookup, not live court data.
- [ ] Privacy page is accurate; AI sharing Off; no backup claim.
- [ ] Synthetic legal source labels/citations are clear; no false legal advice.
- [ ] Consent is explicit and revocable; context is not used when off.
- [ ] Keyboard/focus checks pass; responsive layout acceptable.
- [ ] Optional Myra preview is clearly simulated and falls back safely.
- [ ] No real records, provider calls or external vendor services were used.

## 5. Failure/fallback procedure

1. If the accepted integrated candidate fails: stop both processes and use the frozen fallback worktree at `e6a4316`, start `npm.cmd run dev:web`, open `http://127.0.0.1:5173/dashboard`. State clearly that this is a frozen UI-only synthetic fallback.
2. If only the optional preview fails: leave the accepted baseline running; stop the preview; do not mention a failed preview as a classroom success.
3. If API/UI ports are occupied or startup fails: stop the conflicting process only if it is yours; otherwise use the frozen fallback.
4. Do not attempt live provider/avatar/court integration as a workaround.
5. Record the failure and evidence limitation; do not claim classroom acceptance.

## 6. Evidence/claims to use

- Accepted baseline prior evidence: UI 1287/1287, dashboard Playwright 28/28, Codex PASS at `4843b34`; fresh controlled baseline E2E rehearsal 88 passed/2 skipped/0 failed.
- Optional preview independent evidence at `70f2865`: 9/9 browser tests, targeted 369/369, typecheck, normal exit/cleanup; mocked API only.
- Extraction/PDF correction independent evidence at `39d6091`: 1205/1205 maintained, 971/971 API, 114/114 extraction, PDF/upload 15/15, Helvetica 2459 ms vs unchanged 8000 ms.
- Do not claim production readiness or full classroom acceptance; teacher confirmation and owner final acceptance are pending.

## 7. Sign-off (owner)

- Owner name/date:
- Accepted baseline started cleanly: yes/no
- Synthetic walkthrough completed: yes/no
- Optional preview evaluated separately: yes/no/N/A
- Accessibility/responsive issues observed:
- Defects requiring correction:
- Classroom MVP decision: accept / return for correction
- Notes:

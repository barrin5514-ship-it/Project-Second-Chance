# Owner rehearsal runbook — synthetic integrated demonstration candidate (Thursday 2026-12-03)

Status: private, synthetic-only rehearsal candidate. Not owner acceptance, merge, deployment, publication, real-record or provider authorization. All security/publication/integration/owner gates remain open.

## Candidate identity

| Lane | Commit |
|---|---|
| Persistence/API backend | `4c60089` on `feature/myra-l2-persistence` (docs tip; verified server implementation retained) |
| Dashboard/UI | `4843b34` on `feature/myra-l2-dashboard-ui` (final plain-language employment explanation; app/test source independently verified at `4843b34`; integrated probe verified at `3654801`/`3879c0b`) |
| Frozen classroom fallback | `e6a4316` UI-only checkpoint — unchanged and available if the integrated candidate fails |

The candidate is **not merged**. It runs the persistence server from the persistence worktree and the Vite UI from the UI worktree over loopback. The frozen `e6a4316` remains the safe classroom fallback.

## Start (clean local synthetic runtime)

Use placeholders for machine-specific paths; never use an owner runtime directory or real records.

### 1. Backend (persistence worktree)

```powershell
$persistence = '<persistence-worktree>'
$runtime = Join-Path $env:TEMP ('psc-rehearsal-' + [guid]::NewGuid().ToString('N'))
$env:PSC_RUNTIME_DIR = $runtime
$env:PSC_E2E_NO_KEY = '1'
$env:PSC_EXTRACTION_ENABLED = '1'
$env:PORT = '3001'
Push-Location $persistence
npm.cmd run dev:api
```

`PSC_E2E_NO_KEY` picks the isolated synthetic/key-free mode; it is not a production configuration. `PSC_EXTRACTION_ENABLED=1` enables the local extraction engine only. No external AI/provider or court system is called.

### 2. UI (UI worktree)

```powershell
$ui = '<ui-worktree>'
Push-Location $ui
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/`.

### 3. Frozen classroom fallback (if needed)

Use a separate worktree at `e6a4316` and start only:

```powershell
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/dashboard`. This is the labeled UI-only synthetic walkthrough; it uses no API or provider. State clearly that it is a frozen fallback, not the integrated candidate.

## Rehearsed flow (synthetic data only)

1. **Account:** `/account` → create a fictional `@example.test` account → sign in.
2. **Case/document organizer:** `/cases` → create a case → upload a small synthetic PDF (not a real personal document).
3. **Live document review:** `/dashboard/live` → select the owned case/document.
   - If an outdated extraction is staged (see probe/evidence), show the persistent upgrade warning and deletion date; choose the destructive acknowledgement explicitly.
   - Run the review, inspect extracted detail provenance, confirm/correct a field.
   - Use manual entry: create a detail, edit it, confirm it, show the “Provided by you” provenance label; stop using it.
4. **Employment notice path:** sidebar → Employment notice → use the synthetic sample / live case document → review details → confirm a detail → summary.
   - Show the editable **Draft a response**.
   - Verify **Copy draft** is disabled until “I have reviewed this draft and approve copying it” is checked; no send/file/submit control exists.
5. **Court discovery fallback:** sidebar → Court records help.
   - Search the fictional data (e.g. Rivera), show ambiguous possible matches, select one explicitly, and show the “selected for this session only / not attached or saved” state.
   - Show the guided official Georgia/Nebraska lookup links as the manual fallback. Do not call it a live court result.
6. **Privacy:** sidebar → Privacy.
   - Show AI sharing Off with no enable control and pending provider/consent wording.
   - Show encrypted local storage and the `/cases` deletion path; do not claim backup/recovery is connected.
7. **Synthetic legal RAG:** `/legal` (same signed-in session) → search `notice copy` in Georgia.
   - Show a supported synthetic passage with source authority, version, synthetic URL label and **SYNTHETIC DEMONSTRATION SOURCE**.
   - Show/describe the abstention behavior for an unsupported query if demonstrated; never present synthetic fixtures as real law.
8. **Optional avatar (separate, not part of this candidate):** `/mira` is the bounded Nuance prototype and may require provider availability/key and explicit owner authorization. Do not include it in the integrated MVP rehearsal unless separately authorized; it is not case-aware, not RAG-grounded and not a required five-feature gate.

## Verification already performed

- Full maintained UI suite at final app snapshot `4843b34`: **1287/1287**; dashboard Playwright **28/28**; typecheck/build/publication 12/12/secrets PASS.
- Codex exact-commit PASS for `1605752` (F1–F3/court accessibility), then final Codex exact-commit **PASS for `4843b34`** including the plain-language employment explanation, punctuation-safe negation, corrected-date provenance and 100 targeted assertions.
- Integrated demonstration probe (Chromium and Firefox 159.0): account/case/PDF, warning/ack, review, manual assertions, employment draft gate, fictional court selection, live privacy accuracy, and synthetic legal RAG all PASS; no page errors/provider/off-site court calls; temp runtime cleaned. Probe commit `3654801` verified by Codex; diagnostic header redaction is in `3879c0b` (diagnostic-only).
- Full evidence: `docs/evidence/MVP-feature-coverage-and-integration-audit-2026-12-02.md`; `docs/evidence/MYRA-L2-CP-P10-final-verification-2026-12-01.md`; UI `docs/evidence/MYRA-L2-MVP-coverage-gap-implementation-2026-12-02.md`.

## Known limitations to state during rehearsal

- Court search is local fictional fixtures; no live court integration, no server adapter, no persisted/account-linked candidate. Manual official lookup is the fallback.
- Employment draft is copy-only and synthetic; no send/file path; no dedicated legal deadline calculation.
- Legal RAG corpus is synthetic; no real authoritative sources or human legal review.
- Myra avatar/voice and document-informed conversational Myra are not integrated into this five-feature candidate; avatar remains a separate bounded prototype.
- No account deletion, backup recovery rehearsal, full TLS/hosted deployment, screen-reader/WCAG audit, or real-record use.
- Publication-history blocker `19c3e8a` and all owner/security/publication/merge gates remain open. No push, merge or deployment occurred.

## Shutdown

Stop the Vite and API processes with Ctrl+C, then remove the isolated temp runtime directory. Do not point `PSC_RUNTIME_DIR` at owner data. The frozen `e6a4316` worktree must remain untouched.


# Future Enhancement Backlog — post-capstone

Recorded from owner product-design preferences. None of these is authorized scope expansion for the December 14 capstone. Reconcile against the approved PRD before scheduling.

| Item | Notes |
|---|---|
| Optional Myra-guided onboarding | Needs product/UX spec and consent review |
| Multilingual support | Requires i18n architecture, legal/source translation limits, accessibility review |
| Customizable notifications | Requires delivery, consent and privacy design |
| Progress tracking | Requires persisted user-visible plan and deletion semantics |
| Personalized action plans | Must be evidence-grounded, non-legal-advice and reviewable |
| Comprehensive human legal-assistance referrals | Requires verified directory/provenance, no fabricated referrals |
| Expanded personalized dashboard | Build after core vertical slice |
| Advanced voice interaction | Existing prototype only; consent/provider gating required |
| Broader court/official-resource assistance | Requires permitted access, provenance and fictional fallback |
| Page-text read route | Deferred by OD-7; needs bounds/R16 design |
| Correction migration across extractor versions | Deferred by OD-3; requires span-mapping design |
| Physical-erasure/WAL mitigation | Deferred by OD-8; E1-S3 retention/recovery design |
| Full upload-memory containment for R13 | Required before real/untrusted documents |

Priorities must be owner-approved; no expansion before the approved MVP vertical slice is secure and demonstrable.

## Low-priority fix backlog (not scope expansion) — 2026-11-30

| Item | Notes |
|---|---|
| Assistant-dock narrow-button-width scoping | `apps/web/src/dashboard/dashboard.css:383-387` `.assistant-dock button` also drops the shared narrow-screen full-width rule from the open panel's topic buttons at <=420 px (cosmetic). Recorded by independent failover verification; deferred until after the 2026-12-04 demonstration unless the owner asks sooner; any fix is a new traceable UI-lane commit after the frozen `e6a4316`, with a narrow-viewport assertion, and must not weaken existing focus/overlap/overflow checks. |
| T-PS-6c fixture reconciliation | Not an enhancement: the independently verified test-only correction `6ede96e` must be ported to the UI/integration path before any merge (frozen `e6a4316` does not contain it); recorded here only so the follow-up stays visible. |

## Clarifying notes — 2026-12-02 (no items added or removed)

- **Provider-backed conversational model and live avatar/voice remain unactivated** and require separate owner approval under OD-22/OD-24/OD-25 (provider plan/pricing, spend cap, controls, terms/privacy, explicit bounded activation). They are not authorized scope.
- **Personalized action plans and guided onboarding remain explicit future backlog**; no scope expansion is authorized.
- **Account deletion and backup/recovery are required E1-S3 work, NOT future backlog** (approved FR-04/NFR-05/R18/R19), subject to the owner policy decisions recorded in the E1-S3 synthetic rehearsal evidence.
- No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-02 (phase 2 policy decisions)

- **Provider-backed model/live voice remains unactivated** and requires separate owner approval under OD-28 (pricing, Nuance plan coverage, privacy terms, spending limits/safeguards); no live activation, paid requests, subscriptions or spending are authorized.
- **Personalized action plans and guided onboarding remain future backlog**; no scope expansion is authorized.
- **E1-S3 account deletion, 30-day recovery and encrypted backup retention are REQUIRED work, not backlog** (policy approved under OD-29..OD-34), subject to a precise security contract and independent review before implementation.
- No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (provider strategy approvals)

- **Provider-backed conversational model and live avatar/voice remain unactivated and require separate owner approval.** OD-44..OD-47 authorize investigation, independent verification and provider-independent prepared implementation only — **no provider/vendor contact, activation, purchase, deposit, paid request, spend or case-information transmission**.
- The **$5 total text-only trial ceiling** (OD-46) is a spending safeguard to be verified, not an activation authorization; enforceable safeguards must be confirmed before any live trial.
- **Nuance restrictions remain to be independently verified** (reported legal/privacy restrictions), and the text-provider recommendation is pending verification. A generic non-case avatar, replacing the avatar, or seeking written Nuance terms remains an owner/architecture decision.
- **Personalized action plans and guided onboarding remain explicit future backlog.** E1-S3 account deletion/recovery/backup remain REQUIRED work, not backlog.
- No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (provider verification/recommendation outcome)

- A provider recommendation is **documented** (Claude Haiku 5.5 primary; OpenAI GPT-6 Luna fallback; both current Latest at public list $0.10/1M input + $0.50/1M output) but **no provider/vendor contact, activation, purchase, deposit, paid request, spend or case-data transmission occurred or is authorized**. Activation and procurement remain separate owner decisions.
- **$5 text-only trial** safeguards are planned (1,000-conversation cap; $4.50 soft/$5 hard; bounded turns/tokens; no auto-retry/duplicates; auto-reload off) but not activated; provider usage limits are not hard spending caps. Nuance is verified incompatible with case-aware legal guidance under current terms; current avatar can only be generic/non-case.
- Provider-independent mocked orchestrator is a module/test checkpoint only, not wired to UI/API and not independently verified.
- **No other backlog item is added, removed or reclassified by this note.**

## Clarifying note — 2026-12-03 (owner Dec 3 directive)

- **EXP-05 design direction is approved but final design/implementation/restoration authorization remains pending owner review**; EXP-05 remains OPEN/HIGH until approved, implemented and independently verified. Current ledger checkpoint `412d7a9` exists; proposal `docs/architecture/EXP-05-deletion-control-record-design-proposal-2026-12-03.md` at `a6c00a7`.
- **Myra provider-independent conversation UI** is assigned to Claude with a **mocked provider only**; no UI result yet; no provider activation/spend/real data.
- **Owner contacted Nuance directly** about avatar/voice; preserve avatar, **no permission assumed**, **no additional vendor contact** authorized, response monitoring active; no case/legal data to Nuance under current terms.
- Demo checkpoints `4c60089`/`4843b34`/`e6a4316` preserved for Dec 3/Dec 4/Dec 14; synthetic/mock only with disclosure. Full-suite stability blocker (PDF uploadValidation hang ~6.8 h) remains; no full/API PASS claimed.
- **Personalized action plans/guided onboarding remain future backlog; E1-S3 remains required work.** No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (Myra route verification findings)

- The provider-independent Myra conversation route has **independent verification findings** (MYRA-01 MEDIUM, MYRA-02 LOW); corrections `eea4769` are **pending independent re-verification**. It remains mocked/provider-independent only, not UI-integrated, with no provider activation/spend.
- Expiry corrections are **ACCEPTED_CORRECTIONS_ONLY**; **EXP-05 remains HIGH/OPEN** (raw tombstones/no approved HMAC control-record retention ledger/key custody at that snapshot); full expiry not accepted.
- Claude UI workstream is running separately with untracked files/no commit; no result is included here. Demo checkpoints `4c60089`/`4843b34`/`e6a4316` preserved; synthetic/mock only with disclosure.
- **No other backlog item is added, removed or reclassified by this note.**

## Clarifying note — 2026-12-03 (re-verification PASS; Myra UI findings)

- `eea4769` corrections independently re-verified PASS (MYRA-01/MYRA-02), but the Myra UI initial integration `feb6a5d` has **two open MEDIUM findings** (Shift+Enter/newline-rejection hint conflict; permission-ON vs conversation-preview copy conflict); Claude resumed to fix with no result yet.
- **EXP-05 remains HIGH/OPEN** pending final owner authorization and implementation/independent verification. The route/UI remains mocked/provider-independent only, no provider activation/spend.
- Preserved demo checkpoints `4c60089`/`4843b34`/`e6a4316`; no heavy suites run.
- **No other backlog item is added, removed or reclassified by this note.**

## Clarifying note — 2026-12-03 (final owner checkpoint)

- Myra mocked UI fix `6b3afc0` has a **scoped independent Codex PASS** (Myra 52/52, full 1339/1339, current publication 12/12) but **no browser/E2E/visual testing** and is **not owner acceptance/merge**.
- **Publication history remains BLOCKED** by existing HIGH/MEDIUM history findings; no rewrite authorized. Current-file checks do not clear history. **EXP-05 remains HIGH/OPEN** pending final owner authorization; Nuance avatar preserved with no permission assumed/no additional contact.
- Preserved demo checkpoints; provider/mock only; no activation/spend. No full/API or history closure is claimed.
- **No other backlog item is added, removed or reclassified by this note.**

## Clarifying note — 2026-12-03 (OD-51 EXP-05 and PDF hang)

- **OD-51 is a conditional approval only:** Option B architecture selected; **indefinite retention is NOT approved**; proposal `05460bf` recommends 90-day floor + verified backup-ineligibility continuation + explicitly approved fail-safe; Codex review assigned; final implementation/restore authorization pending owner after review; **EXP-05 remains HIGH/OPEN**.
- **PDF upload-validation hang** is diagnosed (unbounded `worker.terminate()` await) with a proposed bounded-execution fix (4–8 h estimate); it is required stability work, not a new feature, and no assertions/tests were changed.
- Myra UI `6b3afc0` scoped PASS/no browser-E2E-visual; backend `eea4769` bounded PASS; publication history BLOCKED; Nuance no permission assumed/no additional contact; demo checkpoints preserved.
- **No other backlog item is added, removed or reclassified by this note.**

## Clarifying note — 2026-12-03 (EXP-05 proposal review)

- The EXP-05 proposal `05460bf` received **CHANGES_REQUIRED** from independent Codex review: HIGH R01–R06 (authenticated ledger chain/freshness, restore authority/tombstones, intent-first/completion publication, rotation contract conflicts, key custody/initialization, crash-safe migration) and MEDIUM R07–R10 (retention derivation/pruning/terminology/acceptance). **Indefinite retention is not approved.**
- The proposal must be revised and re-reviewed before final owner approval; **no implementation or restore authorization**; EXP-05 remains HIGH/OPEN.
- Preserved demo checkpoints; no provider activation/spend; no heavyweight suites. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (owner schedule update, OD-52)

- Revised schedule: **Dec 4 rough classroom presentation** (protect existing accepted demonstration baseline for Friday); **Dec 15 official MVP readiness deadline**; **Dec 17 Final Demo Day**; **~6-minute presentation**; **Dec 14** internal completion target/buffer.
- **The dates do not authorize scope expansion, backlog promotion, provider activation/spend or requirement relaxation.** All prior owner decisions/restrictions and security/privacy/acceptance gates remain in force; EXP-05 HIGH/OPEN, publication history BLOCKED, browser/visual unverified, R13/R18/R19 and other gates remain OPEN.
- Preserve baseline/freeze commits backend `4c60089`, UI `4843b34`, frozen `e6a4316`. No other backlog item is added, removed or reclassified by this note.

## Feature-lock scope moves — 2026-12-03 (OD-53)

With the **Dec 10 mandatory feature lock**, the following **nonessential** work moves to this future-enhancement register. These are explicit moves, not silent removals; no approval or activation is implied.

| Moved item | Rationale / status |
|---|---|
| Provider-backed Myra text / any provider activation or procurement | Not authorized; no live activation/spend; provider recommendation documented only. |
| Nuance avatar/voice integration and additional vendor work | No permission assumed; owner contacted Nuance; no additional vendor contact; avatar preserved. |
| Advanced conversational UI polish beyond the verified mocked preview | Feature-lock scope; mocked UI only, no browser/E2E/visual verification. |
| Automatic/scheduled backups | Not required where the approved MVP contract permits only owner-authorized manual backups; requires owner/contract change. |
| Any other feature not required for the accepted MVP or mandatory security contract | Must remain recorded with rationale/gate status; no silent scope expansion. |

**Mandatory security is not moved to this register:** EXP-05, backups/no-resurrection, recovery identity/UI, epoch/CAS and independent verification remain required and **OPEN/HIGH**; the critical-path decision (Option A/B/C) remains an owner decision. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (EXP-05 Revision 2; browser smoke)

- EXP-05 Revision 2 (`9de74c5`) responds to Codex R01–R10 and is submitted for re-review; **no implementation/restore/migration/pruning is authorized** and EXP-05 remains HIGH/OPEN. Provisional estimate 107–180 h; owner must choose the feature-lock critical-path option A/B/C before implementation.
- Claude browser smoke was interrupted after >25 min with no result/commit; the untracked E2E spec remains out of docs. Myra UI remains a scoped PASS without browser/visual verification.
- No provider activation/spend; preserved baselines `4c60089`/`4843b34`/`e6a4316`; all gates remain OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (EXP-05 Revision 3)

- EXP-05 Revision 3 (`fb0e2e8`) responds to the Codex second review and is under third review; **no implementation/restore/migration/pruning/key-generation is authorized** and EXP-05 remains HIGH/OPEN. Pruning remains unauthorized; 90-day floor is discretionary; feature-lock A/B/C owner decision remains mandatory.
- Lead will stop further proposal spin after this third review if findings persist and report blocker/redirection.
- Browser smoke interrupted/no result; UI scoped PASS without browser/visual verification. No provider activation/spend; preserved baselines; all gates OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (EXP-05 third review outcome)

- Codex third review of `fb0e2e8` returned **CHANGES_REQUIRED** (R01-M, R02-H, R03-H, R02-M); R06/R07 resolved at design level, R04/R05/R08/R09/R10 resolved. Two corrective attempts have not cleared review; **proposal spin is stopped pending owner/contract/security decision**; Codex recommends separate owner/contract clarification.
- **No implementation/restore/migration/pruning/key-generation authorization; EXP-05 remains HIGH/OPEN.** Redirect recommendation: PDF timeout bounded-execution fix (4–8 h + 2–4 h verification) and/or bounded Myra UI DOM verification; owner feature-lock A/B/C decision still required; no new features after Dec 10.
- No provider activation/spend; preserved baselines `4c60089`/`4843b34`/`e6a4316`; all gates OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (PDF timeout fix)

- PDF timeout fix: builder `1eab8d6` (full 1205/1205, API 971/971) received **CHANGES_REQUIRED**; corrections `468602a` (active-worker retention, rejected-terminate unref, `PDF_MAX_ACTIVE_WORKERS=4` fail-closed cap, test cleanup) are targeted-verified (15/15) but **full/independent re-verification is pending**; no full/API PASS claim.
- Residual: no child-process hard kill; stuck native worker may remain unref'd/count against cap; stronger `SIGKILL` design remains a follow-up, not a feature.
- EXP-05 third review CHANGES_REQUIRED/spin stopped; no implementation/restore/migration/pruning; feature-lock A/B/C owner decision required. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (OD-54 classroom MVP vs production readiness)

- Classroom MVP readiness (synthetic/local) is separated from production readiness; presentation is 5–6 minutes with an optional separate 2-minute video (AI-generated/screen recording/hybrid); teacher confirmation pending. Trackers: `CLASSROOM-MVP-TRACKER-2026-12-03.md`, `PRODUCTION-READINESS-TRACKER-2026-12-03.md`.
- **Production-readiness mandatory items are NOT future backlog and are not waived by classroom MVP:** EXP-05/key custody, encrypted recovery identity/control store, encrypted backups/no-resurrection, deletion/recovery safeguards, epoch/CAS/anti-enumeration, publication-history remediation, provider privacy/licensing/authorization, full independent security verification remain required and OPEN.
- No provider activation/spend; preserved baselines `4c60089`/`4843b34`/`e6a4316`; no real records/live provider/production keys/vendor contact/push/merge/deploy/publication/history rewrite/assertion weakening/silent deferral/misleading production claims. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (PDF re-review RED; bounded browser verification)

- PDF correction `468602a` remains **CHANGES_REQUIRED**: targeted 15/15 PASS but full maintained suite RED (11 failures; reproducible Helvetica 8000 ms overrun under one worker); residual HIGH no child-process hard kill/up-to-4 stuck workers. No full/merge PASS.
- Bounded Chromium verification of UI `ae03f0a` (spec-only) passed 9/9 in 43.8 s but is Chromium-only, error-state/styling gaps, no full Playwright/Vitest rerun and **independent verification pending; not classroom/production acceptance**.
- Owner decisions pending: teacher confirmation, demo UI choice, fallback. Production readiness remains separate/undated; EXP-05 HIGH/OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (classroom runbook; independent verification BLOCKED)

- Classroom demo/video runbook `7396c4b` is planning-only: primary candidate needs independent verification; safe fallback is accepted backend `4c60089` + UI `4843b34`/frozen `e6a4316`.
- Independent Codex classroom verification of `ae03f0a` is **BLOCKED** (sandbox EPERM on Chromium executables; targeted Myra 52/52/source checks pass); builder Chromium 9/9 remains builder-only; **no classroom acceptance**.
- PDF remains RED/CHANGES_REQUIRED; no full PASS. Pending owner decisions: teacher confirmation, demo UI choice, fallback; Dec 10 feature lock; EXP-05/production separate/OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (bounded visual polish)

- Visual polish `c755f3e` (CSS-only + spec) is builder-verified: safe-fallback badge styled via approved `.manual-badge` rule; browser 9/9 after fix; no redesign/global leak. It remains Chromium-only/mocked, not independently verified and not classroom acceptance.
- Codex independent classroom browser verification remains BLOCKED (EPERM); static/targeted verification of `c755f3e` assigned/running. Pending owner decisions: teacher confirmation, primary vs fallback UI, fallback policy; Dec 10 feature lock. PDF RED; production EXP-05 separate/OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (Playwright teardown fix)

- Teardown fix UI `46c6990` is a test-only config change (direct Vite spawn, no app/assertion changes): builder browser 9/9 exit 0; independent Codex browser test bodies 9/9 and targeted UI 369/369 pass, but the **runner normal exit remains BLOCKED** by a persistent sandbox/teardown environment issue. Stop retries; no independent normal-exit browser acceptance claim.
- CSS visual fix `c755f3e` scope PASS/targeted 369/369, no independent normal-exit acceptance. Classroom checklist otherwise unchanged; pending teacher/demo UI/fallback decisions; PDF RED; production EXP-05 separate/OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (external-server test mode)

- UI test-only fix `70f2865` adds `PSC_E2E_EXTERNAL_SERVER=1` (independent verifier owns Vite) to avoid the Playwright webServer teardown hang; default unchanged; builder external-server 9/9 exit 0.
- Independent Codex behavior is **9/9 PASS** with targeted UI 369/369 and clean owned-process cleanup, but PowerShell returned **no runner exit-code value**; classroom acceptance remains BLOCKED pending confirmed Chromium runner exit 0. Stop further browser spin unless simple exit-code wrapper is available.
- Classroom/pending owner decisions, PDF RED/residual HIGH and production EXP-05 separation unchanged. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (OD-55/OD-56 and extraction diagnosis)

- **OD-55:** mocked Myra conversation conditionally accepted for the synthetic classroom preview (independent browser bodies 9/9, targeted UI 369/369, typecheck, builder normal exit) with independent runner teardown limitation OPEN; not full independent/classroom/production acceptance.
- **OD-56 Friday Option C:** accepted baseline primary; mocked preview optional only after controlled rehearsal, clearly simulated, immediate fallback; Friday not dependent on unverified functionality.
- **Extraction diagnosis:** targeted 114/114 PASS, Helvetica 2270 ms/8000 ms; full parallel failures attributed to cross-file CPU contention, not functional regression; sequential config/full sequential verification pending; no full PASS claim. Production EXP-05 unchanged/OPEN. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (sequential extraction correction and PDF containment)

- Sequential extraction correction `39d6091` independently PASS: full 1205/1205, API 971/971, targeted 114/114, PDF/upload 15/15, typecheck, clean processes/ports; root cause cross-file CPU contention, not functional regression.
- PDF containment HIGH remains OPEN (no child-process hard kill; four-worker admission cap only). Child-process `SIGKILL` evaluation (`0d99541`, 9–18 h) is proposed but **not authorized/implemented**; existing worker remains fallback. This is production robustness, not a classroom feature.
- OD-55/OD-56 unchanged; production EXP-05 separate/OPEN; no other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-03 (final independent technical checkpoint)

- UI `70f2865` now has independent normal-run PASS: 9/9 in 26.9 s, targeted UI 369/369, typecheck, clean runner/Vite/port/process cleanup, mocked/simulated/no-provider behavior and bounded a11y checks. Limits: mocked API only; no live backend/provider/real records; bounded accessibility audit.
- Extraction/PDF correction `39d6091` independent PASS (targeted 114/114, full 1205/1205, API 971/971); **PDF containment HIGH remains OPEN** (no child-process hard kill; cap only; evaluation no authorization).
- This is independent technical evidence only — not owner/teacher/full classroom/production acceptance. Friday Option C primary accepted baseline; optional preview after controlled rehearsal/simulated disclosure/immediate fallback; teacher/owner acceptance pending; Dec 10 lock. No other backlog item is added, removed or reclassified by this note.

## Clarifying note — 2026-12-04 (owner-approved Demo Day visual direction and Anam persona)

- **Visual direction is owner-approved for Demo Day.** Preserve the existing application layout, navigation and functionality. Adopt rich navy/gold/cream styling, dimensional buttons, gradients, layered cards, refined typography and subtle animations; maintain accessibility and ease of navigation; keep Myra central. **Do not replace the actual Myra avatar with the illustration in the reference image.**
- **Scheduling:** preserve the current classroom-ready checkpoint and complete the Dec 4 classroom presentation first. Visual improvements are scheduled **after** the classroom presentation and must not interrupt Myra's live integration. They are not classroom-scope changes.
- **Anam persona:** the owner supplied the Anam persona ID for the configured Mia/Dana Myra and authorized applying it plus free-tier live testing and privacy/consent corrections. The persona is configured server-side; the API key remains server-side. A saved persona does not accept the provider-enforced 150-second field, so the client 150-second timer and the provider free-tier 3-minute cap are the remaining controls; no paid overage is authorized.
- **Earlier "live avatar/voice remains unactivated" notes are historical.** They are superseded only for this bounded owner-authorized free-tier Anam classroom integration; they do not authorize paid upgrades, other providers, production use or real records.

## Clarifying note — 2026-12-04 (owner-approved Demo Day visual reference image)

- The owner approved the dashboard concept image as the official Demo Day visual reference: `docs/presentation/design/OWNER-APPROVED-DASHBOARD-REFERENCE-2026-12-04.png`, SHA-256 `24fe43dfb09757f944a574da2322c4e097acb1c3eef2173e33bad158016c4f0a`.
- Approved direction: preserve layout/navigation/functionality/architecture; rich navy, metallic gold and warm cream; gradients, dimensional buttons, layered surfaces, refined typography, subtle lighting and smooth animations; professional legal identity, welcoming and accessible; consistent across the application; desktop/mobile/readable/intuitive.
- Preserve the actual interactive Myra avatar using Mia and Dana. Do not replace it with the illustrated avatar in the reference.
- Implementation begins after the December 4 classroom presentation and requires owner visual review. No visual redesign is part of the current classroom checkpoint.
- See `docs/evidence/OWNER-APPROVED-VISUAL-DIRECTION-2026-12-04.md`.

## Clarifying note — 2026-12-04 Master Development Directive

- OD-58..63 recorded in `docs/planning/OWNER-DECISION-REGISTER.md`; status report `docs/planning/MASTER-DEVELOPMENT-STATUS-2026-12-04.md`.
- Approved visual collage: `docs/presentation/design/OWNER-APPROVED-UI-COLLAGE-2026-12-04.png` (SHA-256 `E8B22689C458510FF5D5ABD99A1F96282FAD49D4C292B4013EB4FC3C42328657`).
- Landing page, universal guidance choice/local narrated tour, actual Myra avatar and dashboard visual refinement are in progress; live voice-guided action journey, six synthetic cases, legal-center expansion, document/OCR enhancements and seven-day deletion remain outstanding and must not be claimed complete.

## Required future enhancement (owner-approved 2026-12-09): automatic multi-document event extraction for Case Review

- Case Review ships with a **reviewed fictional event index** (OD-65). Events are written by the team next to the fictional
  documents and labelled as such in the interface and in the report. They are not automatic extraction and must never be
  presented as such, including in the December 17 presentation.
- Required later: extract several dated events per document, across several documents, with page and excerpt provenance, in the
  existing isolated extraction process. This needs a change to the independently reviewed extractor (one value per field today),
  its own specification, tests and independent review, and an owner decision on real-record handling (R13 stays open: synthetic
  documents only).
- Not part of the MVP and not started. No other backlog item is added, removed or reclassified by this note.

## Mandatory maintenance: publication history gate (owner decision NR-4 / CD-15, December 13, 2026)

The repository is public. These are **mandatory**, not optional enhancements:

1. **Publish through the sanitizer.** Every publication of commits created outside GitHub goes through the consolidation sanitizer:
   - mirror the refs to be published;
   - run `git filter-repo` with the recorded replacement rules;
   - run `scripts/check-publication-history.mjs` on the result;
   - push with a fast-forward only.
   - The commit map is kept for every run.
2. **Absolute local paths** (Windows profile paths under the drive's Users folder, or POSIX home paths) must never be written into tracked files. Use relative paths or placeholders. `npm run check:publication` before every commit catches them in current files.
3. **After checkpoint B merges to `main`,** agents work from fresh clones of GitHub `main`. Local repositories with unsanitized history are archived and not used for new work, so the sanitizer is no longer needed for new commits.

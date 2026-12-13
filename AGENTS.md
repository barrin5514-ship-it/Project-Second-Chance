# Project Second Chance

## Authority and roles

Read `docs/product/BMAD_Architecture_Spine.md` and `docs/product/Project_Second_Chance_PRD.md` before implementation. The Spine records approved AD-01 through AD-10; the PRD distinguishes approved decisions from proposals. A proposal is not an approval. Preserve the original FR and NFR IDs.

The owner reaffirmed on 2026-11-20: DeepSeek builds; Codex independently tests; Claude reviews; the owner approves before merge. Do not impersonate the other models or claim their review occurred. Builder tests do not replace independent testing. Work on feature branches. No merge to main, push, deployment, paid service setup, or external messages without owner authorization.

## First build target selected November 22

The owner selected a bounded avatar-first local connection prototype using the Nuance Mira persona while instructor approval of the capstone remains pending. The current next build target is `docs/stories/V0-S1-mira-connection-spike.md`, with handoff `START_AVATAR_PROTOTYPE.md`. This explicit exception supersedes the older E0-S1-only and avatar-exclusion instructions only for the scope of that prototype. It does not authorize form processing, legal advice, private records, broader MVP implementation, deployment or a paid-plan change. DeepSeek still builds; Codex does not write the application in place of DeepSeek.

The real `.env` must never be read into assistant context, quoted, committed, logged or placed in browser code. Server code may load it programmatically without disclosing values. Use synthetic credentials in tests. The selected avatar was accepted by a token-mint check; no live browser conversation has been verified.

## Delivery update November 23

The owner now reports approval of the entire Project Second Chance project. The corrected Mira prototype at `68a3c1f` passed fresh Codex checks and actual follow-up Claude review, and the owner reports a successful live rehearsal with the microphone off afterward; a read-only provider check confirmed zero active sessions. See `docs/evidence/V0-S1-live-smoke-2026-11-23.md` and the linked verification reports. This newer evidence supersedes the older no-live-conversation statement above. Owner merge approval remains separate and has not been given.

The next slice follows the existing approved delivery sequence: reconcile and complete the missing E0-S1 foundation criteria using the current working code, then proceed through the planned prerequisite gates. Read `START_NEXT_BUILD.md`. Do not restart the scaffold, remove the working opt-in Mira test, or implement the entire MVP in one pass. DeepSeek now builds directly in DeepSeek Harness; Continue and the local CLI wrapper are not required. Broad project approval does not authorize production/private records, automatic legal decisions, deployment or a paid-plan change. Later story boundaries are still refined through the installed stable BMAD workflow.

This folder is Project Second Chance, separate from DevSquadAI, CoachLab and brandon-portfolio. Do not edit those projects or alter global Git trust settings. Check the absolute path, existing files, Git ownership and working-tree state before changing anything. If an existing repository is discovered, preserve unrelated work.

## Integration and next slice — November 23

The owner explicitly approved local integration after fresh Codex retesting and actual Claude follow-up. Mira and E0-S1 are integrated on local `main` at `04a0fb8dcad1d539aaf44e56d28fe63d6e9d8dec`; `docs/evidence/E0-S1-merge-result.md` records the successful post-merge test. Older pending-merge and finish-E0-S1 instructions above are historical. The current branch `feature/e0-s2-source-readiness` is for the bounded investigation in `docs/stories/E0-S2-source-readiness.md`. Research permission is not permission for live court integration, real records, paid access or the next coding story. DeepSeek investigates; Codex verifies; actual Claude reviews; the owner approves its merge separately. Follow START_NEXT_BUILD.md's current section rather than replaying its historical handoff.

## Current delivery update — November 24

The owner explicitly approved E0-S2's local merge after fresh Codex verification and actual Claude follow-up. Main is now `c2a1dca28fd295a1a71d20f5e1e2e230edbfdb13`; see `docs/evidence/E0-S2-merge-result.md`. The historical next-target/pending-merge statements above are superseded. Current next work is `docs/stories/E1-S1-authentication.md` on `feature/e1-s1-authentication`: refine the existing authentication/session slice through installed stable BMAD 6.12.4 and mandatory TDD, then stop at independent gates. Preserve Mira and health. This slice permits fictional-demo accounts only, not protected cases/uploads, hosted access, live court/provider work or a new merge. Read the current START_NEXT_BUILD.md; no Codex-written application implementation is authorized in place of DeepSeek.

## Latest delivery target — E1-S2, November 24

The owner explicitly approved the verified authentication merge. Local main is now `e2edea5a11ba250b881449acaa951844e38abba0`; the maintained suite passed 241 tests on the merged tree. See `docs/evidence/E1-S1-merge-result.md`. Earlier next-target/pending-merge instructions above are historical. Current target is `docs/stories/E1-S2-private-cases-encrypted-documents.md` on `feature/e1-s2-private-documents`: use installed stable BMAD 6.12.4 to refine the bounded private-case/encrypted-document spec and ADRs before TDD implementation. Exact key/recovery, upload-format/limit and retention decisions remain proposals requiring their existing review gates. Fictional only; no extraction/AI/legal/court/hosted activation. Preserve authentication, health and optional Mira. DeepSeek implements; Codex tests; actual Claude reviews; owner approves E1-S2's merge separately. This handoff authorizes no Codex-written application replacement, key generation or real-record processing.

## Binding boundaries

- Modular monolith; React, Vite, TypeScript, Node.js and Express; SQLite metadata with separately encrypted private documents.
- Local and restricted hosted demonstrations use fictional data only. No real records, production launch, automatic legal eligibility, automatic sending or filing.
- No False Hope: never invent legal eligibility, deadlines, court matches, citations or outcomes. Preserve uncertainty and source provenance.
- Cloud AI is optional, provider-independent and explicitly consent-gated on the server. No external AI integration in the first story.
- Use maintained server authentication/session libraries, Argon2id, per-resource authorization and established cryptographic libraries. Never hand-roll cryptography or authentication.
- Never commit secrets, `.env` values, private databases, uploads, sensitive logs or key files. Store keys outside data snapshots and repository files.
- Court searches require permitted access. A functional clearly labeled fictional search plus guided official lookup is an approved MVP fallback. Name matches and user selections are not identity verification.
- Nora/Emma, advocate sharing, phase 2/3 capabilities and production access are outside the first build.

## Execution and evidence

Before application implementation, follow `docs/process/BMAD_STABLE_TDD.md`. Use official BMAD Method stable v6.12, pinned to npm package `bmad-method@6.12.4`; do not install the v7 preview from main, unpinned latest, or a legacy BMAD bundle from another project. A BGLAD wrapper may be used only if its underlying version and overrides are verified compatible with this baseline; the wrapper is not a substitute for checking the installed version. BMAD is not installed merely because these documents exist.

Read `docs/planning/RISK_REGISTER.md` and `docs/planning/RISK_DRIVEN_DELIVERY.md`, then start with `docs/stories/E0-S1-foundation.md` and its linked plan. Do not implement the entire PRD in one pass. Record implementation choices in ADRs, distinguishing them from approved architecture. This project-specific plan supplements the installed stable BMAD workflow; Superpowers is optional and must not replace the chosen BMAD method.

Mandatory TDD: write one behavior test, run it and observe the intended failure, implement the minimum behavior, run it successfully, then refactor with the suite green. Repeat for features and bug fixes. Test-runner setup may precede a behavior test; application behavior may not. A missing dependency, broken import, or compiler error is not sufficient RED evidence. Never fabricate prior RED evidence, weaken a safety assertion to obtain GREEN, or call tests written after behavior test-driven development. Preserve any pre-existing work; report missing TDD evidence honestly.

Every story lists applicable risk IDs and required negative-path tests before coding. Recheck applicability at story start and completion. Future-story controls stay OPEN until evidence exists; a story can finish without closing unrelated future risks, but cannot activate the risky capability ahead of its gate. Report actual commands, versions, exit codes, test counts and limitations, plus RED/GREEN/refactor evidence and requirement/risk links. Never describe unrun tests as passing or design controls as verified security. A source inspection, manual check or configuration check is not mislabeled as a TDD behavior test.

Failed required tests, critical security issues, unauthorized disclosure, unsupported legal claims or fictional/live mislabeling block completion and merge. Finish the assigned story, produce the handoff evidence, and stop for independent testing.

## Owner Git checkpoint preference — November 24

The owner requested frequent, meaningful commits and pushes to https://github.com/barrin5514-ship-it/Project-Second-Chance.git. Save scoped work at completed checkpoints, after the checks appropriate to that change; do not wait until an entire feature is finished. Record failing or incomplete verification honestly. Routine feature-branch pushes are authorized by this instruction; merges, force pushes, deployment and changes to repository visibility still require separate owner authorization. Never stage everything blindly: exclude credentials, private runtime data, keys, uploads, generated output and owner-local editor settings. A pushed checkpoint is not merge approval or a passing review gate.

## Evidence integrity — November 27, 2026

Historical evidence is append-only. Do not overwrite earlier test totals, failures, dates, commit references, reviewer findings, TDD exceptions or risk statuses with newer results. Use dated amendments/addenda and preserve provenance; mark unrecoverable evidence unavailable rather than fabricating it. The permanent rules and the current task/risk reconciliation are in `docs/process/EVIDENCE_INTEGRITY.md`; the Task 06 restoration record is `docs/evidence/E1-S2-history-restoration-2026-11-27.md`. Current PASS results do not close outstanding verification, approval, publication, recovery or owner-decision gates.

## Dynamic roles, escalation and test processes — 2026-11-27

No model has a permanent role. DeepSeek may build/coordinate, Claude or Codex may independently test, and either model may independently review, assigned by task, capability, environment, availability and current blockers. A model never certifies its own implementation. If an assigned model is unavailable or blocked, preserve work, record the blocker, notify the owner, choose an eligible alternative, and continue from the last verified checkpoint; if no independent agent remains, mark the gate BLOCKED. Routine rotation is authorized; fabricated independence is forbidden.

Blockers are reported immediately. If unresolved for 15 minutes, report the problem, evidence, attempted corrections, alternatives and whether owner intervention helps. Do not repeat an unsuccessful approach without materially new evidence. At 30 minutes, escalate the unresolved blocker for owner decision and continue other safe unblocked work.

The custom reusable test-process supervisor is deferred to the infrastructure backlog by owner direction (2026-11-28) after independent review found unresolved PID-race, ancestry, descendant-discovery, interruption and coverage issues. Native Playwright execution is restored. Test runners must still use isolated runtimes, protect unrelated processes and owner runtime, preserve real exit codes and report cleanup honestly. Do not claim the deferred supervisor passed. Independent verification remains mandatory before any checkpoint PASS.

## Committed-checkpoint verification — November 27, 2026

Working-tree verification is not committed-checkpoint verification. Every task must declare its implementation and test dependency inventory. Required implementation, regression tests and their dependencies must be committed together in a scoped checkpoint before independent verification. A provisional local commit is created after builder verification; Codex must verify that exact commit in a clean isolated workspace with no uncommitted overlay contributing to the result, and Claude reviews the same commit and Codex evidence. Corrections create additional traceable commits. A task is PASS only after its final committed snapshot passes all required checks; reports name the exact verified commit hash. Scoped staging must not omit required implementation dependencies. Unrelated uncommitted work remains preserved, and historical failures/incomplete checkpoints remain visible. The coordinator enforces `requiredFiles`, `sourceDependencies`, `testDependencies` and `requireCleanCheckpoint` through `bglad/checkpoint-integrity.mjs`; do not mark PASS on a working tree, overlay or missing dependency.

## Publication safety — November 27, 2026

Run `npm run check:publication` and `npm run test:publication` before staging/publishing documentation or evidence. The check scans current tracked/untracked non-ignored files for absolute user paths, credential markers, environment/database/key/ciphertext paths; it does not scan published Git history. **Future publication also requires `npm run check:publication:history` and `npm run test:publication:history`, which scan every reachable commit, not only current files.** Current-file redaction does not remove historical exposure. Any history rewrite, force push, remote deletion, visibility change, deletion or publication requires separate owner authorization; see `docs/evidence/E1-S2-publication-safety-2026-11-27.md`.

## BGLAD local coordinator (November 26)

The project-local coordinator is `bglad/orchestrator.mjs`; usage and current limitations are in `bglad/README.md` and `docs/evidence/BGLAD-automation-verification-2026-11-26-resume.md`. The owner submits one assignment to DeepSeek; DeepSeek implements and verifies it, then runs `node bglad/orchestrator.mjs run --task bglad/task.json`. It invokes Codex noninteractively, then Claude Code, records durable state/logs, and enforces at most two corrective attempts. Full automatic DeepSeek correction uses `--builder-dsh` through the installed Harness account route and the non-secret `bglad/headless-account.patch.yml`; no API key is stored in the project. Claude review requires a valid Claude Code login. Codex behavioral tests should use the isolated-copy/no-cache method in `bglad/README.md`; do not bypass the sandbox. The coordinator never pushes, merges, deploys, migrates, bypasses authentication or accesses owner runtime data. A blocked/CHANGES_REQUIRED state is a safe stop for the current DeepSeek session; it is not owner approval.

## Owner schedule update — December 3, 2026

The owner revised the demonstration schedule: **December 4** rough classroom presentation (protect the existing accepted demonstration baseline for Friday); **December 15** official MVP readiness deadline; **December 17** Final Demo Day; presentation duration **~6 minutes**. **December 14** remains an internal completion target/buffer before the official MVP deadline.

These dates do **not** relax any security, privacy, verification, acceptance, publication or owner-decision gate; all previous owner decisions and restrictions remain in force. Preserve baseline/freeze commits backend `4c60089`, UI `4843b34`, frozen classroom fallback `e6a4316`. See `docs/planning/PRESENTATION-DEMO-SCHEDULE-2026-12-03.md`. Current blockers/statuses (including EXP-05 HIGH/OPEN, publication history BLOCKED, browser/visual unverified) remain in force.

## Feature-lock schedule update — December 3, 2026

The owner approved **OD-53**: **December 4** rough classroom presentation; **December 10 mandatory feature lock**; **December 11–13** security verification/bug fixes/regression; **December 14** internal MVP acceptance; **December 15** official MVP readiness; **December 16** final rehearsal; **December 17** Final Demo Day; presentation **~6 minutes**.

**After December 10:** no new features or scope expansion. Only necessary bug fixes, security corrections, accessibility, verification and demonstration stabilization are allowed. Unfinished nonessential features must move to the future-enhancement register; **mandatory security must not be silently deferred**.

Critical-path/risk assessment: `docs/planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md` (remaining mandatory security scope ~120–220 h single-writer vs ~5 working days; EXP-05/backups/no-resurrection/recovery identity/UI/epoch-CAS/independent verification at critical risk; options A/B/C require an owner decision, target before December 5; no deferral authorized). Preserve baseline/freeze commits `4c60089`/`4843b34`/`e6a4316`; every security, privacy, verification, acceptance and publication gate remains in force.

## Classroom MVP / production-readiness separation — December 3, 2026

The owner approved **OD-54 Option D**: **classroom MVP readiness is separate from production readiness.**

- **Classroom MVP deadlines:** Dec 4 rough classroom presentation; **Dec 10 mandatory classroom MVP feature lock**; Dec 11–13 verification/security corrections/bug fixes/stabilization; Dec 14 internal classroom MVP acceptance; Dec 15 official classroom MVP readiness; Dec 16 final rehearsal/video completion; Dec 17 Final Demo Day.
- **Presentation:** 5–6 minutes covering implemented features, technical/design rationale, verified facts/figures; separate 2-minute video may be AI-generated, screen recording or hybrid. Teacher confirmation of classroom scope pending.
- **Classroom scope is synthetic-only, local and non-public:** approved dashboard/Myra, provider-independent mocked conversational text, synthetic upload/extraction/review, confirmed context/consent, employment guidance/next steps, privacy/responsible legal-info boundaries, responsive/accessibility, transparent simulated/incomplete disclosure.
- **Production readiness is separate and undated; it is not canceled, waived or accepted by classroom MVP.** Mandatory production items remain OPEN, including EXP-05/key custody, encrypted recovery identity/control store, encrypted backups/no-resurrection, deletion/recovery safeguards, epoch/CAS/anti-enumeration, publication-history remediation, provider privacy/licensing/authorization and full independent security verification.
- Trackers: `docs/planning/CLASSROOM-MVP-TRACKER-2026-12-03.md` and `docs/planning/PRODUCTION-READINESS-TRACKER-2026-12-03.md`; critical-path links `docs/planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md` and `docs/planning/CLASSROOM-MVP-CRITICAL-PATH-2026-12-03.md`.
- Preserve `4c60089`/`4843b34`/`e6a4316`. Synthetic-only; no real records, live provider, spend, production keys, vendor contact, push, merge, deploy, publication, history rewrite, assertion weakening, silent deferral or misleading production/security claims. Nuance/avatar preserved with no permission assumed and no additional vendor contact.

## Approved dashboard layout — December 13, 2026

The owner stated that the dashboard layout shown in their Microsoft Edge window at `localhost:5273/dashboard` is the approved layout and that this must be clear on every branch: left sidebar, the "Welcome back" heading, the large "Hi, I'm Myra" card, and, when the panel is open, Myra's video beside the text. Reference picture: `docs/design/approved-dashboard-2026-12-13.jpg`. Its code is in commit `3b82f06` on `fix/anam-temporary-allowance-2026-12-10`.

- Do not change this layout, or replace it with an older dashboard, without the owner's approval.
- Before showing or judging the dashboard, check the branch contains it, and use a desktop-width window (about 1264 px or wider). A narrow browser pane shows the phone layout, which is not the reference.
- Branches cut before this commit have an older dashboard or none. Bring the approved files forward before any user-interface work there; do not build on the older ones.

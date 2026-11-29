# MYRA-L1 acceptance-to-evidence matrix — 2026-11-29

Status: dated acceptance evidence for the clean local candidate. This matrix does not grant owner acceptance, merge or publication authorization.

## Authority and scope

No standalone committed MYRA-L1 A1–A7 story was found in the repository. For this closeout, the authoritative acceptance criteria are:

- The owner's 2026-11-29 MYRA-L1 A7 final-acceptance assignment, A1–A7.
- `docs/product/Project_Second_Chance_PRD.md` F4 / FR-16–20 and AD-07.
- `docs/product/BMAD_Architecture_Spine.md` AD-07 and the No False Hope boundary.
- `docs/planning/RISK_REGISTER.md` R04 (legal hallucination/outdated sources), R11 (authentication/session), R20 (test honesty) and R22 (provenance/fictional mixing).
- R1 and R2 owner-requested protections preserved by the A7 work.

This is a dated acceptance matrix, not a new product requirement or a waiver of risk-register gates.

## Candidate identity

- Candidate branch: `candidate/a7-clean-2026-11-29`
- Implementation commit: `59b61e3c4e98814e357a82ffe15b9e0c35622722`
- Implementation parent: `91eebc60e6cf1b3903809841c74653261617f412`
- Verified tree source: `4f6d1df8e4e5ff71187e6a0f7b02fb8737956df9`
- Candidate implementation tree hash: `63723bcc775ce77a1889eda7e693702dc320875b`
- Prior documentation checkpoints: `fd4fefad09c79aa9bc87d0a184b3b69d9d340283` (first addendum) and `adbb693bbccce1641e0b27a8c8ce92855e15583a` (first matrix revision). Both are documentation-only; subsequent documentation amendments do not change the implementation tree.
- Documentation amendments after the implementation commit do not change behavior, tests or configuration. The final Git tip of `candidate/a7-clean-2026-11-29` is authoritative; the implementation identity remains `59b61e3` / tree `63723bcc...`.
- No contaminated WIP commit is an ancestor. Candidate ancestry history scans have passed in isolated single-branch/no-tags clones at the prior documentation checkpoints; the final-tip scan is repeated after each docs-only amendment.

## Acceptance matrix

| ID | Acceptance requirement | Implementation evidence | Independent evidence | Status |
|---|---|---|---|---|
| A1 | Legal source registry: curated synthetic source/version records, authority, jurisdiction, effective dates, review/provenance, no unsupported authority | `apps/server/src/legal/sourceRegistry.ts`, `syntheticCorpus.ts`, `syntheticClaims.ts`; `sourceRegistry.test.ts`, `syntheticClaims.test.ts` | Full maintained 641/641; API 407/407; scanner 20/20 | Implemented; independently tested; candidate-verified |
| A2 | Source persistence: reviewed records persist and are readable through the repository; integrity/checksum/field consistency; missing/corrupt records fail closed | `sourceRepository.ts`; `sourceRepository.test.ts`; evidence-integrity tests | Full/API suites; A7 evidence-integrity tests; mutation C1/C4/C5/C6/C7/R5 | Implemented; independently tested; candidate-verified |
| A3 | Retrieval: jurisdiction/effective-date filtering, bounded retrieval, abstention/no-result and unavailable behavior, no inferred claim support from retrieval alone | `retrievalService.ts`, `legalRoutes.ts`; `retrievalService.test.ts`, `legalRoutes.test.ts`; `tests/e2e/legal.spec.ts` | Main browser 88 passed/2 intentional skips; full/API; mutation A3/C2/C6/C7 | Implemented; independently tested; candidate-verified |
| A4 | Claim-level evidence: approved claim/passage mapping, exact source-span/excerpt validation, citation integrity, conflict aggregation beyond retrieval limits, fail-closed unknown evidence | `claimSupport.ts`, `syntheticClaims.ts`; `claimSupport.test.ts`, `evidenceIntegrity.a7.test.ts`, `syntheticClaims.test.ts` | A4/A7 targeted tests; full/API; mutation C1–C7/R1–R6/S1 | Implemented; independently tested; Codex source review; candidate-verified |
| A5 | Protected retrieval API: authentication, session provenance, CSRF/Origin, request bounds, rate limiting, no-store/generic failures, no cross-account data | `legalRoutes.ts`, `auth.ts`, `retrievalService.ts`; `legalRoutes.test.ts`, `legalSessionProvenance.test.ts`, `legalClientContract.test.ts`, `passiveSessionCheck.test.ts`, `sessionStore.test.ts` | API 407/407; F1 passive/auth tests 10/10; F2 idle 5/5; absolute 3/3; mutation A1–A5/G3/G4 | Implemented; independently tested; candidate-verified |
| A6 | Legal interface: synthetic labels, citations/source metadata, supported-claim display only on evaluated evidence, withholding/abstention, safe rendering, session lifecycle and stale-response prevention | `LegalPage.tsx`, `legalClient.ts`, `sessionSignal.ts`; `LegalPage.test.tsx`, `LegalPage.a7.test.tsx`, `legalClient.test.ts`, `legalClientContract.test.ts` | Main browser 88/2; R2 legal-client tests; full/Web tests; mutation W1–W15 | Implemented; independently tested; candidate-verified |
| A7 | Integrated verification: real-browser workflow, cross-window/session lifecycle, idle/absolute expiry, evidence integrity, adversarial scenarios, mutation harness, scanner, full regression/security gates, clean candidate | A7 source/tests/configs; `docs/evidence/MYRA-L1-A7-*`; this candidate | DeepSeek: full 641/641; API 407/407; main 88/2; idle 5/5; absolute 3/3; harness 31/31; scanner 20/20; mutation 32 DETECTED/6 mapped SURVIVED/0 inconsistent; type/build/audits PASS; candidate history/current scans PASS; ports clean | Implemented; independently tested; Codex candidate-equivalence review; A7 technical verification ready |
| R1 | Account/session identity isolation: session provenance binding, hidden/unfocused withholding, stale response rejection | R1 source/tests preserved in candidate; `LegalPage.identity.test.tsx`, `legalSessionProvenance.test.ts` | A7 cross-window/expiry browser tests; full/API/browser; Codex source review | Preserved; independently tested; candidate-verified |
| R2 | Response consistency and verified-claim display: strict response validation, contradiction withholding, malformed state rejection | `legalClient.ts`, `LegalPage.tsx`, `legalRoutes.ts`; R2 tests preserved | Full/Web tests; main browser; mutation W1/W15; Codex source review | Preserved; independently tested; candidate-verified |

## Boundary statements

- A1–A7 are a **synthetic legal-intelligence foundation**, not live legal advice, real legal records, external AI, court integration, hosted production use or verified legal accuracy.
- Real-source ingestion, qualified legal review, real records, hosted deployment and broader activation remain outside this acceptance matrix and outside the current approval boundary.
- R04 (legal accuracy/hallucination), R08 (real-user use), R11 hosted/TLS, R21 hosted access and related risk-register gates remain OPEN where not explicitly evidenced.
- Synthetic-only enforcement, no external provider transmission and no owner-runtime access remain required.

## Verification summary at candidate

- Full maintained: **641/641**
- API: **407/407**
- Main browser: **88 passed / 2 intentional skips**
- Genuine idle-expiry browser: **5/5**
- Genuine absolute-expiry browser: **3/3**
- Mutation harness: **31/31**
- Publication scanner: **20/20**
- Candidate mutation run: **32 DETECTED / 6 mapped SURVIVED / 0 INCONCLUSIVE / 0 inconsistent**
- Typecheck/build: PASS
- Full/production audits: **0/0**
- Secret/current-file/candidate-history/coordinator/git-integrity: PASS
- Ports/processes: clean

The two browser skips are intentional `chromium-narrow` duplicate-project skips for bfcache tests that execute in `chromium`. The six mapped survivors are documented coverage/defense limitations, not implementation defects; see the addendum.

## Owner-reserved decisions

Historical TDD and M8/M14 limitations are recorded as accepted in the 2026-11-29 owner direction and addendum; they are not pending reopen decisions and carry no detection/reproduction credit. Remaining owner decisions are: survivor/browser/stall coverage acceptance, publication/history handling, final A7/MYRA-L1 acceptance, merge/deployment and broader activation. Independent testing and review do not substitute for owner acceptance or publication authorization.

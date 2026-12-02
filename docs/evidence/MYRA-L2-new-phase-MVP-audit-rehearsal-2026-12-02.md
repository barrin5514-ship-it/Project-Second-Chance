# New phase — approved-MVP coverage/integration audit and integrated rehearsal candidate (2026-12-02)

Status: append-only phase record. It records the audit result, the newly verified approved-MVP gap implementations, the synthetic integrated rehearsal candidate/runbook, and the remaining Dec-14 vs future classification. It does **not** grant owner acceptance, merge, publication, security certification, production or real-data authorization. No product code changed by this record; no push, merge, deployment, real records, owner-runtime access or provider transmission occurred. Frozen classroom fallback `e6a4316` remains preserved.

## 1. Audit result summary

Source: `docs/evidence/MVP-feature-coverage-and-integration-audit-2026-12-02.md` at persistence tip **`fb47588b7ebc1db5709b12046de9bee4c47529ee`** (parent `4c60089`).

- **F1 Accounts/sessions/private cases/encrypted documents** (FR-01–05): implemented and integrated; substantially ready for a synthetic rehearsal. Missing for full acceptance: account/complete-account deletion UI, backup/recovery rehearsal (E1-S3/R19), R13 upload-memory containment, TLS/hosted restricted demo; deletion is live-only.
- **F2 Case organizer + document review** (FR-06–10): implemented/integrated with real API; substantially ready. No OCR (image-only pages intentionally withheld), no persisted missing-documents checklist, no generated plain-language summary; external AI consent intentionally absent.
- **F3 Employment notice assistant** (FR-11–15): synthetic five-step journey + new response draft from confirmed/corrected facts only, editable, approval-gated copy, no send/file path; ready synthetically; richer notice-type/date explanation remains future polish.
- **F4 Synthetic legal information/RAG** (FR-16–20): synthetic curated corpus, retrieval, claim support/citation verification, abstention and labeled UI ready; no real sources, human legal review or provider/model gateway — real activation future/gated.
- **F5 Court discovery** (FR-21–27): approved **fictional search fallback** with ambiguity/no-result/unavailable states, explicit session-only selection and guided official Georgia/Nebraska lookup; ready synthetically. No server court adapter, no live/permitted integration, no persisted/account-linked selection.
- **Privacy controls** (FR-04): encrypted local storage + owner-only access + live/deletion-path copy accurate; no account deletion, backup/retention disclosure or provider consent/revocation; synthetic privacy demonstration ready.
- **Myra avatar/voice:** bounded separate `/mira` Nuance prototype, not integrated and not an MVP five-feature requirement.
- **Myra text interaction/conversational integration, document-informed guidance, onboarding, persisted personalized action plans, advanced voice modes, live court adapters, full upload-memory containment, recovery/backup:** **future/open** (not required for the five-feature synthetic Dec 14 demonstration unless owner expands scope).
- **Dec 14 classification:** the five approved MVP features are required for the Dec-14 synthetic acceptance package, but that acceptance still requires owner acceptance and full accessibility/recovery disclosures; it is not closed by this audit.

## 2. New approved-MVP gap implementations and independent verification

- **UI commit `8c5f1f8`** (parent `74492df`) implemented only the confirmed approved-MVP gaps: court fictional fallback (FR-21–26), employment response draft (FR-14/15) and live privacy accuracy (FR-04). No live court integration, provider, real records, RAG/Myra expansion or new product scope; no server changes.
- **Codex independent verification of `8c5f1f8`:** full maintained **1274/1274**, typecheck/build/publication (12/12)/secrets, dashboard Playwright **28/28**, no scope creep/server changes; verdict **CHANGES_REQUIRED** with F1 (employment journey retained extraction/draft/approval after live selection change), F2 (editing draft did not invalidate prior copy approval) and F3 (live privacy still displayed browser-tab-only claim).
- **Corrections commit `1605752`** (parent `8c5f1f8`): employment resets on live client/case/document changes with generation-guarded in-flight responses and approval invalidated on edit; privacy copy mode-aware; court validation alert associated via `aria-invalid`/`aria-describedby`. Prospective RED recorded for each fix before implementation.
- **Codex exact-commit verification of `1605752`: PASS** — full maintained **1278/1278**, dashboard Playwright **28/28**, typecheck/build/publication (12/12)/secrets PASS; F1–F3 closed; court accessibility verified; no scope creep or server changes. This is the independently verified app/test snapshot.
- Evidence: UI `docs/evidence/MYRA-L2-MVP-coverage-gap-implementation-2026-12-02.md` (amendments at the commits above).

## 3. Integrated synthetic rehearsal candidate and runbook

- **Candidate identity:** backend persistence commit **`4c60089`** (verified server implementation retained) + UI/dashboard commit **`3879c0b195b63fbbe16f81e97af6aa5aaed823de`** (integrated-demonstration probe with diagnostic redaction; app source independently verified at `1605752`).
- **Runbook:** `docs/evidence/OWNER-REHEARSAL-integrated-demo-2026-12-03.md` at `fb47588` — private/synthetic-only; backend from the persistence worktree with an isolated temp `PSC_RUNTIME_DIR`, `PSC_E2E_NO_KEY=1`, `PSC_EXTRACTION_ENABLED=1`, port 3001; UI from the UI worktree with `npm run dev:web` → `http://127.0.0.1:5173/`; rehearsal flow covers account → case/PDF → live review with retention warning/ack → manual assertion → employment draft (approval-gated copy, no send) → fictional court search/selection + official manual fallback → live privacy accuracy → authenticated synthetic legal RAG; shutdown/steps and known limitations are documented.
- **Independent verification:** Codex **focused PASS** on integrated probe commit **`3654801`** for **Chromium and Firefox 159.0**: live account/case/PDF, retention warning/ack, review `FICT-0001`, manual create/edit/confirm, employment draft approval gate, fictional court search/selection, live privacy accuracy, authenticated synthetic legal RAG; all flags true, no page errors, no provider/off-site court requests, ports clean.
- **Builder evidence:** Chromium + Firefox 159.0 integrated probe PASS on the same flow; after Codex's low diagnostic finding (raw diagnostic JSON included transient synthetic session references/Firefox Set-Cookie headers), commit **`3879c0b`** redacts authentication headers from diagnostics only — no application behavior change. Builder rerun after redaction passed all required flags.
- **Frozen fallback:** `e6a4316` remains untouched and available as the labeled UI-only synthetic classroom fallback (`npm run dev:web` → `http://127.0.0.1:5173/dashboard`); it must be labeled a frozen fallback, not the integrated candidate.

## 4. Remaining open gates and limits

- **Owner acceptance and merge** of the integrated candidate/final snapshots remain OPEN; this record and the audit are not acceptance.
- **Security certification, publication and integration** gates remain OPEN; **publication-history blocker** `19c3e8a` / `.probe-a7/out.txt` remains OPEN; no history rewrite/push/publication.
- **R13** upload-memory containment; **R19** backup/recovery and account-lifecycle/restore rehearsal (E1-S3) remain OPEN; no account deletion/backup claims.
- **Full WCAG/screen-reader audit** is not performed; court a11y fix is scoped evidence only. **WebKit not exercised**; integrated independent probes cover Chromium and Firefox 159.0 only.
- **Live court access is not permitted/implemented**; court search is clearly labeled fictional; no paid/automated court access, no live official integration.
- No push, merge, deployment, real records, owner-runtime access or provider transmission; synthetic data only. Frozen `e6a4316` is preserved.
- Audit effort estimates are planning approximations, not measurements; historical independent evidence was referenced, not re-run.

## 5. Dec-14 vs future classification (recorded for owner planning)

- **Required for the Dec-14 five-feature synthetic acceptance package:** F1 accounts/private organizer + deletion demonstration with recovery/backup limitation disclosure; F2 upload/extraction/review/manual assertions/retention/ack; F3 employment journey + approval-gated response draft; F4 synthetic curated legal retrieval with citations/abstention; F5 fictional court search + explicit selection + manual official fallback; privacy/AI-off boundary and synthetic labels; accessibility/keyboard evidence. Owner acceptance, full accessibility and recovery disclosures remain required and OPEN.
- **Future-enhancement/open (not required for the five-feature synthetic demo unless the owner expands scope):** Myra-guided onboarding, multilingual support, persisted personalized action plans, advanced voice modes, integrated case-aware Myra text/RAG/document-informed guidance, broader referrals, expanded personalized dashboard, page-text read route, extractor-version correction migration, physical-erasure/WAL mitigation, live court adapters (external permission dependent), full upload-memory containment before real untrusted documents, full backup/recovery.

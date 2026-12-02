# Myra controlled integration — phase 1 local text guidance (2026-12-02)

Scope: owner-authorized Myra integration, implemented **without any external provider activation, paid request or spending change**. The local text guidance, consent store, context reader and legal-citation adapter run entirely against synthetic fixtures and existing local legal RAG. This record is not owner acceptance, security certification, merge or publication approval.

## Delivered

### Server: explicit consent + local deterministic guidance
- `apps/server/src/myra/myraConsentStore.ts`: per-account revocable SQLite consent row (`myra_document_guidance_consent`); no consent value is inferred or pre-enabled.
- `apps/server/src/myra/myraContext.ts`: reads **only confirmed/corrected extraction fields and confirmed manual assertions** for an owned, ready case; corrected values are labelled user corrections with no document-page claim; manual entries keep `notIndependentlyVerified`.
- `apps/server/src/myra/myraLegal.ts`: reuses `LegalRetrievalService` and the approved-claim evaluator; only supported synthetic claims become citations. No unsupported passage is turned into a legal conclusion.
- `apps/server/src/myra/myraGuidance.ts`: deterministic local response composer. It:
  - explicitly says it is legal information, not legal advice;
  - uses document details only when consent is granted and the case is selected;
  - withholds eligibility/deadline/outcome conclusions;
  - labels synthetic citations and uncertainty;
  - handles no-consent, no-confirmed-details, no-supported-legal-source and legal-source-unavailable fallbacks without inventing law;
  - recommends human legal help and says nothing is sent or filed.
- `apps/server/src/myra/myraRoutes.ts`: authenticated loopback routes:
  - `GET /api/myra/consent` → current permission;
  - `POST /api/myra/consent` / `DELETE /api/myra/consent` → explicit grant/revoke with exact Origin + CSRF;
  - `POST /api/myra/guidance` → bounded JSON, query length/control-character validation, case-id validation, per-account rate limit, no-store/session-reference headers, generic errors, no document read without consent.
- `app.ts`/`main.ts`: mount and local wiring; no provider/network dependency added.

### UI: text guidance with controls and safe fallback
- New `/myra` page (`apps/web/src/myra/MyraPage.tsx`, `myraClient.ts`):
  - explicit **Allow Myra to use confirmed details from this case** action and **Revoke permission and clear this conversation**;
  - own-case selector; explicit label that permission is on/off;
  - chat transcript with synthetic citation list, uncertainty list, used-confirmed-detail count, and closed fallback text;
  - optional link to the existing bounded `/mira` Nuance prototype, clearly stating text remains usable if avatar/voice is unavailable and the avatar does not share the conversation;
  - no auto-send/file/eligibility/deadline conclusion; signed-out/error states.
- Route added in `main.tsx`; no provider SDK loaded on `/myra`.

## Verification (builder)

- Server full maintained: **1130/1130**, 75 files; API: **896/896**, 55 files; typecheck/build/audit/publication/secret checks PASS.
- Myra guidance unit tests 6/6; Myra route tests 6/6; Myra page tests 5/5 (mocked service/account/cases).
- Tests exercise: explicit grant/revoke, no-context-without-consent, confirmed-context use, citation mapping, negation/decision withholding, unavailable fallback, invalid input/host/CSRF, and UI revoke clearing.

## Recorded TDD deviation (must remain visible)

The initial server module scaffold and `/myra` UI scaffold were written before their behavioral tests; therefore this record does **not** claim prospective RED evidence for those initial scaffolds. Tests were added afterward and all pass. This is a TDD-process deviation for owner disposition, analogous to prior recorded deviations; subsequent behavior changes must use prospective RED→GREEN→REFACTOR. No test was weakened to obtain GREEN.

## Not done / intentionally excluded

- No external AI model/provider call, no paid request, no subscription/spend, no live Nuance activation.
- No voice transcription/coupling or avatar/text transcript sharing; `/mira` remains a separate bounded prototype.
- No real legal sources, real records, account deletion/backup recovery, or production/TLS/hosted work.
- Provider capability/cost/privacy/latency/spending-control investigation remains to be documented; owner billing/account data has not been accessed.
- R13, R19, publication-history, security certification and owner acceptance remain OPEN; no push/merge/deployment occurred. Frozen classroom fallback `e6a4316` and verified rehearsal candidate backend `4c60089`/UI `4843b34` are preserved.

## Dated correction - server/UI provenance and consent headers (2026-12-02)

Independent Codex verification of server commit 7d8fd9a confirmed full server 1130/1130 and API 896/896, typecheck/build/audit/publication/secrets and 81 independent consent/security/fallback assertions, but returned CHANGES_REQUIRED on evidence and one header:

1. The server evidence file described a UI implementation that lives in a separate UI worktree and is not in the server snapshot. Correct provenance: server 7d8fd9a contains only the consent/context/guidance backend; the /myra page, client and five page tests are UI commit 82a38b0, with integrated probe commit 25239c9. Server full/API counts must not be presented as including UI tests.
2. Consent POST/DELETE used no-store without the shared X-PSC-Session-Ref header. Fixed: both consent mutations now use the shared headers middleware; maintained route test asserts the session-reference header and no-store.
3. The initial-scaffold implementation-before-tests deviation remains recorded and **requires owner disposition**; passing independent functional/security checks do not establish prospective RED/GREEN.

Server correction validation: Myra tests 6+6; typecheck PASS. Fresh independent server verification of the correction is requested. UI /myra remains separately committed and must be verified against its own exact commit; no external provider activation or spending occurred.


## Dated amendment - server findings and coverage correction (2026-12-02)

Independent Codex verification of server 7d8fd9a raised two server-side items and noted missing direct context-reader coverage. Corrections:

- Consent POST/DELETE now use the shared session-reference/no-store header middleware; maintained route test asserts X-PSC-Session-Ref and Cache-Control.
- Guidance text is now bounded to 4,000 characters before the API response, with an explicit shortened-response suffix and uncertainty marker; the UI client accepts up to 5,000 characters so valid bounded replies are not rejected (F3 alignment).
- Added direct confirmed-context reader tests covering confirmed fields, corrected values (no page attribution), manual assertions (not independently verified), exclusion of unreviewed/reverted/unknown fields, deleted documents and foreign/unknown cases.

Server full maintained now **1133/1133**, API **899/899**, typecheck/build/audit/publication 12/12/secrets PASS. The initial-scaffold TDD deviation remains recorded and subject to owner disposition; these corrections were implemented after the independent findings, not claimed as prospective RED for the original scaffold. Fresh independent verification requested.

## Final targeted independent verification of server `133b41e` (2026-12-02)

Codex's final targeted verification of exact server **`133b41e0449bc3968735e10bf6f2dcb812d56a99`** passed Myra server tests **15/15** and typecheck on an exact isolated snapshot; it reviewed consent/context filtering, bounded composition, session headers and authorization/CSRF boundaries and reported **no additional high/medium server regression in scope**. The same final job passed integrated **Chromium and Firefox 159.0** probes against the exact server snapshot with Myra consent/revoke flags and no page errors.

Not independently rerun for this server commit: full server 1133/1133, API 899/899, build/audit/publication/secrets (builder-reported). This is targeted PASS for the corrected Myra server scope, **not** owner acceptance, merge, security certification or publication approval. The initial-scaffold TDD deviation remains an open owner-disposition item; passing functional/security checks do not establish prospective RED/GREEN. UI final commit is `29fe9bd` (Myra source `b1309ca`), separately verified.


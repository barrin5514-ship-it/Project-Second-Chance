# Owner priority reset — Myra first, E1-S3 paused (2026-12-02)

Status: append-only register/evidence record of the 2026-12-02 owner priority reset. It is **not** owner acceptance of Myra, contract revision, E1-S3 implementation evidence or a verification claim. No code or contract changed by this record; no push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. Frozen classroom fallback `e6a4316` and rehearsal candidate backend `4c60089`/UI `4843b34` are preserved.

## 1. Owner directive

- **Myra is the highest development priority for the Dec-14 demonstration.**
- **E1-S3 implementation and contract revisions are PAUSED after the safe checkpoint.** E1-S3 remains an **outstanding MVP requirement — not abandoned and not future backlog**.
- **No provider activation, spending or live voice** (OD-28 boundary unchanged).
- Preserve `4c60089`/`4843b34`/`e6a4316`; all R13/R18/R19/publication/accessibility/security/owner gates remain OPEN.

## 2. Myra — completed, outstanding, and verification status

- **Completed (builder):** local controlled text + consent document guidance at server `133b41e` and UI source `b1309ca`/docs `29fe9bd`; race hardening at UI `0a47f33`; F1–F5 corrections at UI `c03f190` (parent `0a47f33`).
- **Outstanding / not accepted:** OD-27 conditional TDD acceptance is **NOT satisfied**.
  - Independent Codex full regression on exact UI `0a47f33` + server `133b41e` returned **CHANGES_REQUIRED** with **F1–F5**: failed consent reads preserving private state; consent revalidations committing out of order; stale session-check rejection overriding a newer successful validation; pending consent revalidation crossing a session generation; pending replies rendering while revocation revalidation is pending.
  - That Codex run's full UI/server/API suites stalled after the Vitest banner and were interrupted; Playwright/browser caches were unavailable in the verifier checkout; audit was blocked by registry certificate validation — **environment BLOCKED, not PASS**.
  - Builder corrections at UI `c03f190`: prospective RED for all five; Myra page **22/22**, client **3/3**, full maintained UI **1312/1312**, Playwright **28/28**, typecheck/build/publication/secrets PASS, integrated Chromium+Firefox 159.0 probes PASS. **These are builder evidence only and have not been independently re-verified.**
  - **Independent Claude review is in progress and must not be claimed as complete.**
  - **A fresh full independent Codex regression on the corrected exact commits remains required** before OD-27 can be satisfied.
- Previous verified Myra phase-1 targeted Codex PASS remains UI `b1309ca` + server `133b41e`; it does not cover the later race/F1–F5 corrections.
- No provider/network path, live Nuance activation or spend in any phase.

## 3. E1-S3 — paused safe checkpoint (outstanding requirement)

- **Approved lifecycle contract preserved:** final reviewed commit `41b81f72c4661ea405d818c7ec16099f0cb18bb9`; independent Codex PASS recorded in `docs/evidence/E1-S3-contract-independent-approval-2026-12-02.md` at commit `a80442316b5625681391025fe5907c295a7ec8bf`. No further contract revision authorized while paused.
- **Recovery utility + global session revocation checkpoint:** `1226e74f3bd563a3f2aef3eddd78877c44a59f21` (parent `a804423`).
  - `apps/server/src/account/recoverySecret.ts`: strict 32-byte/unpadded-base64url validation and domain-separated SHA-256 derivation (`psc-recovery-secret-v1` + NUL + raw bytes); raw secret not transmitted; known-answer vector and malformed-input tests.
  - `SqliteSessionStore.destroyAllForUser(userId)`: destroys only sessions whose serialized Passport user matches; foreign/malformed rows untouched; idempotent; tests cover two sessions for one account, another account, anonymous/malformed rows.
  - **Verification:** focused server tests **13/13** (recovery utility 3, session revocation 2, existing session-store tests 8); typecheck/build/publication 12/12/secrets PASS. **No full-suite and no independent verification** for this checkpoint; no security closure claimed.
- **Not started:** deletion/recovery API, UI, backup implementation, database migration or further E1-S3 implementation. R18/R19 remain OPEN.
- E1-S3 remains a **required MVP item**; the pause is a sequencing decision, not a scope removal.

## 4. Preserved state and open gates

- Preserved: frozen `e6a4316`; rehearsal candidate backend `4c60089`/UI `4843b34`; approved E1-S3 contract `41b81f7`; E1-S3 utility checkpoint `1226e74`.
- **OPEN:** R12/R14/R16/R18/R19, R13, publication-history blocker `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; Myra OD-27 independent verification; E1-S3 implementation beyond the utility; provider activation/spend not authorized.
- No push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. No gate or risk is closed by this record.

## 5. Attribution

- Owner priority directive and preservation instruction recorded from the owner directive.
- Myra completed-work figures (`c03f190`) are **builder evidence**; the earlier independent F1–F5 CHANGES_REQUIRED and environment BLOCKED result is preserved; Claude review is in progress and not claimed.
- E1-S3 checkpoint figures are **focused builder verification only**; contract approval is an independent Codex PASS on `41b81f7` as recorded at `a804423`, not owner acceptance or implementation verification.

## Addendum — 2026-12-02: OD-27 verification closure status

- **Claude-review condition SATISFIED:** independent **Claude Code `claude-opus-5.5`** reviewed exact UI **`c03f190`** + server **`133b41e`** in read-only/no-edit mode and ran targeted Myra **25/25**; verdict **APPROVED** for the OD-27 Claude-review requirement. **C1 LOW/unclosed** (UI consistency only: busy can be set false with the old consent value while revalidation is pending; server re-checks consent per request, no disclosure); **C2/C3 informational**. Claude did not run full suite/Playwright/build/probes/server tests and does not claim them. Evidence commits **`bda8d1a`**/**`01cfb8a`** (`docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`).
- **Full independent Codex regression condition NOT SATISFIED:** a fresh full Codex regression on exact `c03f190`/`133b41e` remained **BLOCKED by verifier environment**. Actual independent results: UI full maintained **1312/1312**, Myra targeted **25/25**, F1–F5 diagnostic scenarios **5/5**, **Chromium integrated probe PASS**; all **28 Playwright cases reported passing but the runner stalled during teardown** (no dashboard PASS claimed); **Firefox target crashed**; server full/API suites stalled (an earlier API attempt was **898/899**, single failure only from the disposable directory-name rule; config **8/8**). No aggregate Codex PASS exists. Remaining work is **environment stabilization and a fresh full pass**, not a new Myra finding. Evidence commit **`b0ed793`**.
- **OD-27 as a whole remains UNSATISFIED** (Codex full-regression condition outstanding); C1 remains LOW/unclosed. No owner acceptance, merge, provider activation/spend or real-data use is claimed.
- **E1-S3 remains paused** after checkpoint **`1226e74`**; approved contract **`41b81f7`** preserved; no E1-S3 code beyond the recovery utility/global session-revocation primitive. Preserved `e6a4316`/`4c60089`/`4843b34`; R13/R18/R19/publication/accessibility/security/owner gates remain OPEN.

## Addendum 2 — 2026-12-02: independent Codex browser gate PASS; OD-27 still unsatisfied

- **Fresh independent Codex browser gate on exact UI `c03f190` / server `133b41e` PASSED both Chromium 159.0 and Firefox 159.0 integrated probes** (Myra consent/guidance/revoke flags true, no page errors). This required documented verifier-environment flags: clone-local browser cache plus `MOZ_DISABLE_CONTENT_SANDBOX=1`, `MOZ_DISABLE_GMP_SANDBOX=1`, `MOZ_DISABLE_GPU_SANDBOX=1`, `MOZ_CRASHREPORTER_DISABLE=1`, `MOZ_HEADLESS=1`, `LIBGL_ALWAYS_SOFTWARE=1`. The earlier Firefox target crash is therefore a verifier-environment issue, not an application defect; **no application source changed**.
- **Other independent results on the exact commits:** Myra targeted **25/25**; server Myra **15/15**; server typecheck PASS; exact UI full **1312/1312** previously independently passed; browser probes PASS.
- **Still outstanding:** Dashboard Playwright **all 28 cases reported passing but runner teardown stalled with non-zero aggregate exit — no dashboard aggregate PASS claimed**; full server/API execution remains incomplete. **OD-27 remains UNSATISFIED** because its full independent regression requires a clean dashboard exit 0 and full server/API execution. **C1 remains LOW/unclosed.** Do not claim OD-27 closure or owner acceptance.
- **E1-S3 remains paused** after checkpoint **`1226e74`**; approved contract **`41b81f7`** preserved; no E1-S3 code beyond the recovery utility/global session-revocation primitive. No provider activation/spend/live voice; no owner acceptance/merge; all R13/R18/R19/publication/accessibility/security/owner gates remain OPEN. Preserved `e6a4316`/`4c60089`/`4843b34`.
- **Evidence:** UI docs commit **`8529dd1`** (parent `b0ed793`, `docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`); prior actual results `b0ed793`; Claude evidence `bda8d1a`/`01cfb8a`.

## Addendum 3 — 2026-12-02: independent dashboard harness PASS; OD-27 UI/browser scope satisfied, overall pending owner decision

- **Fresh independent Codex dashboard harness PASSED on exact UI `c03f190` / server `133b41e`:** dashboard Playwright **28/28 passed, exit 0** using a verification-only harness with externally started Vite and **no managed `webServer` teardown**; wrapper exit 0 and ports free. **Chromium 159.0 and Firefox 159.0 integrated Myra probes PASS** (consent/guidance/revoke flags true, no page errors). Independent Myra targeted **25/25**; server Myra **15/15**; UI and server typecheck PASS. The prior independent exact-snapshot UI full maintained **1312/1312** on `c03f190` is carried; it was not rerun in this final dashboard gate. Exact server archive files matched; no application/test edits, installs, provider/spend/push/real data. Evidence: UI docs commit **`c2fef8b`** (parent `8529dd1`).
- **OD-27 UI/browser scope — SATISFIED** by fresh independent Codex evidence on the exact commits.
- **Server full maintained/API — still BLOCKED:** a sharded attempt stalled after the Vitest banner before any test count, and earlier attempts also stalled in the verifier environment; **no full server/API PASS is claimed**. The server Myra subset is independently **15/15** and typecheck passes, but that is not a full server/API regression.
- **OD-27 overall — UNSATISFIED pending an owner decision:** (A) accept the independent UI/browser full regression plus server-targeted evidence as sufficient for OD-27, or (B) require a clean full server/API run. Do not claim OD-27 closure before that decision. **C1 remains LOW/unclosed.**
- **E1-S3 remains paused** after checkpoint **`1226e74`**; approved contract **`41b81f7`** preserved; no E1-S3 code beyond the recovery utility/global session-revocation primitive. No provider activation/spend/live voice; no owner acceptance/merge; all R13/R18/R19/publication/accessibility/security/owner gates remain OPEN. Preserved `e6a4316`/`4c60089`/`4843b34`.

## Addendum 4 — 2026-12-02: OD-27 verification conditions SATISFIED

- **Full independent Codex server regression PASS** on exact server **`133b41e`** in a clean isolated clone named `ProjectSecondChance` (preinstalled dependencies, no installs/edits): full maintained **1133/1133 passed**, 76 files, exit 0, 363.5 s; API **899/899 passed**, 56 files, exit 0, 279.8 s; typecheck, build, publication safety, publication tests 12/12 and secret verification PASS. Nonfatal warnings only (Node localStorage unavailable without `--localstorage-file`; build chunk >500 kB). Full and API suites overlap; counts are not additive.
- **Combined exact-commit independent evidence now satisfies OD-27's verification conditions:** Claude review of exact UI `c03f190` + server `133b41e` **APPROVED** (targeted Myra 25/25; C1 LOW, C2/C3 informational); independent Codex UI full **1312/1312** exact UI; dashboard verification-harness **28/28 exit 0**; Chromium+Firefox integrated Myra probes PASS; Myra targeted **25/25**; server Myra **15/15**.
- **TDD/race conditions:** initial TDD deviation permanently documented and **not retroactively claimed**; required cross-tab revocation/in-flight, initial-load session changes and out-of-order revalidation gaps closed with **prospective RED** tests.
- **C1 remains LOW/unclosed** as a UI-consistency follow-up (server re-checks consent per request and returns no document context after revoke; no disclosure).
- **Not claimed:** owner acceptance, merge, security certification, publication approval, provider activation/spend/live voice, real data, push or deployment.
- **E1-S3 remains paused** after checkpoint **`1226e74`**; approved contract **`41b81f7`** preserved; E1-S3 remains an outstanding MVP requirement, not abandoned; no E1-S3 code beyond recovery utility/session revocation. R13/R18/R19/publication-history/accessibility/WebKit/security/owner gates remain OPEN. Preserved `e6a4316`/`4c60089`/`4843b34`.
- **Evidence:** UI docs commit **`a008952`** (parent `c2fef8b`, `docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`); earlier `c2fef8b`/`8529dd1`/`b0ed793`/`bda8d1a`/`01cfb8a`.

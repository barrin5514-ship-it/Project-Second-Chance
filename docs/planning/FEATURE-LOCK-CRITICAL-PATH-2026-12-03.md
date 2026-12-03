# Feature-lock critical path and MVP risk assessment (2026-12-03)

Owner schedule: **Dec 4 rough classroom presentation**, **Dec 10 mandatory feature lock**, **Dec 11–13 security verification/bug fixes/regression**, **Dec 14 internal MVP acceptance**, **Dec 15 official MVP readiness**, **Dec 16 final rehearsal**, **Dec 17 Final Demo Day**. Presentation ≈ six minutes. After Dec 10 only necessary bug fixes, security corrections, accessibility, verification and demonstration stabilization are allowed. No new features or scope expansion.

## 1. Bottom line

The approved mandatory E1-S3 security scope **cannot** realistically be completed and independently verified by the December 10 feature lock with the current remaining work. Missing work includes EXP-05 authenticated ledger/anchor and tokenized migration, encrypted backups/no-resurrection restore, encrypted recovery identity/control store, recovery/deletion/privacy UI, epoch/CAS late-write enforcement, and independent verification. This is a **schedule/scope conflict**, not a reason to silently defer mandatory security.

A safe MVP cannot claim official readiness while those mandatory controls remain open. The owner must choose one of the options in §5 before Dec 5; this document does not authorize deferral or scope reduction.

## 2. Remaining work and estimates

Estimates are planning ranges from current evidence; they exclude provider/avatar work.

| Workstream | Estimate | Status / dependency |
|---|---:|---|
| EXP-05 revision to address Codex R01–R10, re-review | 10–18 h | Proposal only; Codex CHANGES_REQUIRED |
| EXP-05 authenticated ledger/anchor, tokenized lifecycle, migration | 30–50 h | Mandatory; not implemented |
| Restore-time no-resurrection suppression | 12–20 h | Depends on ledger + backup |
| Encrypted backup create/expire/cleanup | 20–32 h | Mandatory; not implemented |
| Encrypted recovery identity/control store | 12–20 h | Mandatory; not implemented |
| Recovery/deletion/privacy UI | 8–16 h | Mandatory disclosure path; not implemented |
| Epoch/CAS late-write enforcement | 8–16 h | Mandatory; partial/not complete |
| PDF upload-validation hang fix | 4–8 h | Diagnosis ready; fix not implemented |
| Independent verification of mandatory scope | 15–25 h | Depends on implementation |
| Myra browser/E2E smoke (mocked UI) | 2–4 h | Claude task running; not committed |
| Publication-history remediation | owner decision | BLOCKED HIGH/MEDIUM history findings; no rewrite |

Single-writer mandatory path is roughly **~120–220 h**, excluding Myra and provider work. Available implementation time before feature lock is about five working days (Dec 5–9 plus today), so even with safe frontend/backend parallelism the mandatory scope does not fit.

## 3. Critical path

1. **Now–Dec 4:** protect accepted baseline (`4c60089`/`4843b34`/`e6a4316`); finish only bounded stability items that do not touch the demo baseline. Rough presentation must use the accepted baseline.
2. **Dec 5–6:** owner decision on §5; finalize EXP-05 design corrections and re-review; PDF-hang fix; no new nonsecurity features.
3. **Dec 7–9:** only the owner-approved mandatory security subset; independent verification starts as each slice lands. No new feature work.
4. **Dec 10:** feature lock. Only bug fixes, security corrections, accessibility, verification and demo stabilization afterward.
5. **Dec 11–13:** security verification, regression, corrections only.
6. **Dec 14:** internal acceptance decision. If mandatory security remains open, acceptance must state that truthfully and cannot claim MVP readiness.
7. **Dec 15/16/17:** official readiness, final rehearsal, Demo Day. Demo remains synthetic/mock-only with explicit disclosure.

## 4. Features at risk

| Feature / requirement | Risk | Reason |
|---|---|---|
| EXP-05 (HIGH) | **Critical** | Design review has 6 HIGH findings; no implementation authorization; major migration |
| Encrypted backup + 30-day expiry + no-resurrection | **Critical** | Not started; depends on EXP-05 ledger/anchor and backup subsystem |
| Recovery/deletion/privacy UI | High | Backend partly exists; no UI/privacy disclosures; mandatory |
| Encrypted recovery identity/control store | High | Not implemented; required by recovery contract |
| Epoch/CAS late-write enforcement | High | Not complete; required to prevent resurrection/stale writes |
| Full independent security verification | High | Depends on above; cannot fit after Dec 13 if implementation lands late |
| PDF hang fix | Medium | Root cause/proposal ready; 4–8 h + verification; affects full-suite confidence |
| Myra mocked conversation UI | Medium | Scoped independent PASS; no browser/E2E/visual verification; not merged |
| Publication-history remediation | High (gate) | BLOCKED; owner decision required; no rewrite authorized |
| Provider-backed Myra text | Deferred/unauthorized | No activation/spend; not a Dec 10 feature |
| Nuance avatar/voice | Deferred/unauthorized | No permission; no additional vendor contact |

## 5. Prioritization options requiring owner decision

### Option A — Security-first, explicit MVP scope reduction (recommended if dates are fixed)
- Freeze the accepted demo baseline for Dec 4.
- Use Dec 5–10 for **only**: PDF-hang fix, EXP-05 design revision/Codex re-review, and the highest-value mandatory security slice that can be safely completed and verified (likely authenticated tokenized ledger/anchor + migration; **not** full backup/restore/recovery UI).
- Move unfinished mandatory security items to an owner-approved **post-MVP security completion plan**; do not claim official MVP readiness until complete. This is explicit deferral, not silent.
- Risk: owner may not accept an MVP that lacks mandatory security; dates may need to move.

### Option B — Dates fixed, accept an explicitly incomplete security MVP for the class demonstration
- Freeze feature set at the accepted baseline plus verified mocked Myra UI and stability fixes.
- Demo/label simulated/incomplete/unverified functionality clearly.
- Do **not** claim E1-S3/MVP security acceptance; all gates remain open.
- Fastest path to Dec 17, but weakest security position; owner must accept this explicitly.

### Option C — Security-first, extend feature lock/internal target
- Keep Dec 4 rough presentation on the accepted baseline.
- Move feature lock and internal acceptance far enough to complete EXP-05, backups/no-resurrection, recovery identity/UI, epoch/CAS and independent verification.
- Preserve official Dec 15/17 only if scope is reduced; otherwise the schedule needs owner-approved extension. This is the only option that preserves all mandatory security requirements without an incomplete-MVP claim.

**Recommendation:** If the mandatory security requirements remain non-negotiable, choose **Option C** (move feature lock/internal acceptance) or **Option A with an explicit post-MVP security completion plan and no MVP-readiness claim**. Do not choose Option B implicitly; it requires an explicit owner decision and disclosure.

## 6. Prioritization if only a narrow security slice can proceed before Dec 10

1. Preserve accepted baseline and rough presentation.
2. PDF upload-validation timeout hardening (stability, 4–8 h + 2–4 h verification).
3. EXP-05 design revision/review (no implementation without final authorization).
4. If authorized: authenticated tokenized ledger/anchor + migration (security foundation), then restore suppression only when backup artifacts exist.
5. Myra browser smoke/verification only if it does not consume security capacity; otherwise demo mocked UI with disclosure or keep accepted baseline.
6. Move provider-backed text, avatar/voice, nonessential conversational enhancements and other scope expansion to the future-enhancement register.

## 7. Nonessential scope to move to future enhancements (not silently removed)

- Live provider-backed Myra text and any provider activation/procurement.
- Nuance/avatar/voice integration and additional vendor work.
- Advanced conversational UI polish beyond the verified mocked preview.
- Automatic/scheduled backups if the approved MVP contract requires only owner-authorized manual backups.
- Any features not required for the accepted MVP / mandatory security contract; each must be recorded in the future-enhancement register with rationale and gate status.

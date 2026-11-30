# MYRA-L2 engine hardening and wall-budget escalation — 2026-11-29

Status: builder checkpoint; independent review has findings; acceptance blocked by a real host-performance boundary.

## Applied hardening (DeepSeek)

- Production `createExtractionEngine` takes no caller overrides; injectable factory remains test-only.
- Malformed/absent abort-signal shape rejected before spawn (`invalid/input-type`).
- Digest comparison uses SHA-256 + `timingSafeEqual`.
- Wall deadline is captured before spawn; the timer covers launcher/spawn time.
- Raw bidi controls escaped; UTF-8 BOM/mojibake removed from containment source; canonical tests use Unicode escapes.
- EOF-detected transport violations outrank exit-13/14 child-crashed; containment/abort/timeout retain precedence.
- Handle-isolation test renamed to reflect that it proves CRT fd-3 invisibility, not native handle isolation.
- Descendant fixture now stays alive briefly so the launcher can classify active-process-limit deterministically.

## Verification

- Sequential targeted suite: **78 passed**, but the two real end-to-end cases below intermittently fail the 5 s wall.
- Full/API at previous checkpoint `81f7220`: maintained **947/947**, API **713/713**, typecheck/build PASS, audit 0.
- Host state during failing run: launcher+hello ~2.6–2.8 s (previous ~1.1–1.3 s); Helvetica ~4.9 s; image-only test ~5.1 s; missing-launcher retry ~5.1 s.
- No security control was weakened to obtain a pass.

## Blocking decision

The owner-approved 5,000 ms wall budget is too tight once the timer correctly includes launcher startup under host load. Required owner/technical decision:

1. Increase the extraction wall budget (e.g. 8,000 ms) while retaining the 256 MiB Job Object limit and all other bounds; update contract/ADR/tests, or
2. Approve an optimized launcher/runtime approach that reduces startup below the current boundary, or
3. Accept a documented performance limitation and rerun acceptance on a less loaded host.

No budget change is made without authorization.

## Other open findings

- Missing contract-mandated tests: safe PDF.js option assertion, JavaScript/action/attachment non-execution fixture, continuous-stream fixture, child input-frame negative tests, native Job membership/handle isolation, real KILL_ON_JOB_CLOSE, orphan-PID proof.
- Add-Type transient artifact attribution remains unverified.
- Upload-validator external-memory exposure (R13) remains OPEN.
- Parent persistence/API contract amendment, owner confirmation of Type1-only subset, persistence/API/UI and full browser integration remain open.

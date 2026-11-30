# MYRA-L2 extraction engine — final technical checkpoint 2026-11-30

Checkpoint: `7fc6c64e7c5ee9e95b8006b039c84c25cf3d0be2` on `feature/myra-l2-document-extraction` (job-list fix descendants `400feef`, `bb6a530`, `7a2646e`, `7fc6c64`).

## Required exact-commit evidence

- Native independent suite: **18/18**.
- T-B2-10 hostile JavaScript/OpenAction/Launch/EmbeddedFiles fixture: **1/1**, filtered core run.
- Full maintained: **969/969**, 63 files.
- API: **735/735**, 43 files.
- Typecheck: PASS.
- Build: PASS.
- Audit: 0 vulnerabilities.
- Browser main: **88 passed / 2 intentional skips**; idle **5/5**; absolute **3/3**; ports clean.
- Local rerun preserved: first full run after the checkpoint had 1 non-reproduced failure under concurrent work; the exact rerun passed 969/969. First API run had 1 non-reproduced failure; exact rerun passed 735/735. Both are recorded, not hidden.

## Independent verification

- Codex independently cloned the exact commit, checked a clean detached snapshot, 41 direct dependency versions, 0 lockfile mismatches, and ran native 18/18, T-B2-10, full 969/969, API 735/735 and typecheck PASS.
- Codex's native negative control at the old racy launcher failed genuinely: child outside job/not terminated; tests therefore detect the orphan window.
- Claude reviewed exact `7fc6c64` and returned **APPROVED** for the technical engine checkpoint, conditional on the cleanup census, browser/session gates and OPEN R13/other risks.
- Codex's final assessment withheld unconditional PASS only because its WMI process census was access-denied (2 unreadable candidates); DeepSeek's process query after browser gates found no extraction/test child or server/listener. This residual census limitation is recorded, not waived.

## Containment closure evidence

- `PROC_THREAD_ATTRIBUTE_JOB_LIST` assigns the child to the Job Object at creation; post-create assignment removed.
- Job-list pointer lifetime, fail-closed setup/spawn, child-inside/launcher-outside checks and hash pin verified.
- Native coverage: launcher death during creation window, KILL_ON_JOB_CLOSE, orphan prevention, native job/control handle isolation, continuous-stream child, Add-Type artifact trace/cleanup, eight child input negatives, crash mapping, process-wide production concurrency, PDF.js safe options, T-B2-10 hostile content.
- R13 upload-validator external-memory exposure remains OPEN; upload validation's PDF.js worker is outside the extraction Job Object. No claim of complete process-memory containment.

## Engine status

The **technical engine checkpoint** is supported by independent exact-commit evidence and Claude approval. This is **not owner acceptance**, not merge/push authorization, and does not close R13, publication-history, OD-12/provenance, or persistence gates.

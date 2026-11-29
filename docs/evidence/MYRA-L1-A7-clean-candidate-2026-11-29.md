# MYRA-L1 A7 clean candidate — acceptance addendum (2026-11-29)

Status: candidate verification evidence. Not owner acceptance, merge approval or publication authorization.

## Candidate construction

- Clean base: `91eebc60e6cf1b3903809841c74653261617f412` (last accepted feature checkpoint).
- Verified A7 tree source: `4f6d1df8e4e5ff71187e6a0f7b02fb8737956df9`.
- Candidate implementation commit: `59b61e3c4e98814e357a82ffe15b9e0c35622722`.
- Candidate branch: `candidate/a7-clean-2026-11-29`.
- Candidate parent: `91eebc6`; the contaminated WIP history and probe artifacts are not ancestors and were not imported.
- `git diff --quiet 59b61e3 4f6d1df` produced no output: the candidate implementation tree is exactly the verified A7 tree. This addendum is a documentation-only commit after that tree transfer; it does not change application code, tests, scripts or configuration.

## Owner disposition — historical TDD exception

The documented historical TDD process exception is accepted for its narrowly defined historical scope. This does not waive correctness, security, regression testing, independent testing or independent review. Historical evidence is preserved. Retroactive RED is not represented as prospective TDD. Future implementation must use prospective behavioral RED/GREEN testing.

## Owner disposition — M8/M14

The authoritative original M8/M14 mutation records have not been recovered. The documented limitation is accepted. Both existing defensive guards are retained. No claim is made that M8 or M14 was detected, independently reproduced or historically verified. No functional or security defect is asserted from the missing records; they remain an evidence limitation, not a substitute mutation definition.

## Six mapped mutation survivors

| Mutation | Behavior mutated | Protection / remaining defense | Classification |
|---|---|---|---|
| A2 | Removes the GET-only condition from passive-check detection | Passive checks are currently issued as GET checks against the session endpoint; the active session path still exists for normal requests. No test sends a passive marker on a non-GET request. No demonstrated privilege or correctness change. | Acceptable documented coverage limitation; future test recommended |
| C4 | Removes checksum equality from served-record consistency | Content equality, identity, jurisdiction, effective dates, review status and synthetic flag are still compared; removing only checksum does not admit the observed altered records. | Redundant defense / equivalent behavior |
| C5 | Removes content equality from served-record consistency | Checksum and the other reviewed record fields are still compared; removing only content does not admit the observed altered records. | Redundant defense / equivalent behavior |
| R3 | Removes the 1000-character supported-claim bound | The claim must also be contained in the excerpt, and client response validation bounds excerpts/claim text; the existing oversized test is rejected by the excerpt path before display. | Acceptable documented coverage limitation |
| R6 | Stops passing the request jurisdiction to the evaluator | Retrieval and response validation still constrain jurisdiction; the evaluator otherwise defaults to the source jurisdiction. No demonstrated cross-jurisdiction display path was found, but no direct route-level regression test distinguishes this mutation. | Acceptable documented coverage limitation; future route test recommended |
| W15 | BroadcastChannel listener accepts any message | Same-origin channel only; a foreign message can trigger a re-check/reset but carries no identity or session data and cannot authorize access. | Acceptable documented coverage limitation |

No survivor is classified as an actual implementation defect or as an unresolved functional defect. These dispositions are security/coverage judgments, not claims that the six survivors are harmless in every future context.

## Two intentionally skipped browser tests

Both are skipped only in the `chromium-narrow` project by:

`test.skip(testInfo.project.name !== 'chromium', 'launches its own Chromium; one viewport project is enough')`

1. `a page restored from the back/forward cache shows no earlier result or phrase`
2. `a page restored after the browser changed to another account shows nothing from the earlier account`

They launch their own Chromium with back/forward caching enabled and execute in the `chromium` project. The narrow-project skips avoid a second independent Chromium launch; equivalent behavior is executed in the primary browser project. The two counted skips are intentional viewport skips, not intermittent failures. Remaining risk: no narrow-viewport bfcache-specific execution.

The previously reported intermittent bfcache stalls (two of six isolated runs timed out) are not classified as intentional skips. The full suite passed on this candidate. The cause remains unexplained and is retained as a non-blocking intermittent-environment limitation; tests were not rerun until a pass.

## Verification notes

`npm run check:publication:history` on the preserved contaminated WIP branch remains expected to fail at `19c3e8a:.probe-a7/out.txt: session-cookie`; no value is displayed. That finding is not imported into this candidate's ancestry. Publication remains blocked pending owner authorization.

## Disposition provenance clarification (2026-11-29)

The owner's 2026-11-29 closeout direction explicitly accepted the documented historical TDD process exception within its narrow historical scope and recorded acceptance of the M8/M14 evidence limitation. Those two entries are therefore **recorded/accepted historical limitations for this closeout**, not pending decisions to reopen them. Neither entry grants detection/reproduction credit, waives correctness or security, or substitutes for prospective TDD.

Still pending owner decisions are: acceptance of the six survivor coverage dispositions, the two intentional browser-skip limits and the unexplained intermittent bfcache stalls; remediation/publication authorization for the preserved contaminated WIP history; final A7/MYRA-L1 acceptance; and any merge/deployment. The acceptance matrix at `docs/evidence/MYRA-L1-acceptance-matrix-2026-11-29.md` records the mapping.

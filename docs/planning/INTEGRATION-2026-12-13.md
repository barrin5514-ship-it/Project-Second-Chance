# Unified integration branch — December 13, 2026

Owner authorization (December 13): prepare `integration/unified-2026-12-13`, one working version with all
approved functionality and the approved dashboard. Not authorized: merge into `main`, publish, delete
branches.

## Starting point

The branch starts at `2492831` (approved code `3b82f06` plus the approved-layout record). Checked with
`git rev-list` and `git cherry` against every local branch and `origin/*`:

- 86 local branches are already fully contained, including all work from the December 5 dashboard,
  language, Myra, persistence, document, security, support, case-review and allowance branches.
- 23 refs have commits not contained. Fifteen of them differ only by documents already applied.
- The rest hold no approved feature that is missing:

| Branch | What is not contained | Decision |
|---|---|---|
| `feature/myra-l2-independent-fixtures` | 2 test fixture files (November 29) | Left out: test assets, not product |
| `feature/myra-l2-persistence-contract` | 1 review probe test (November 30) | Left out: review asset |
| `wip/a7-claude-unverified` | Unverified draft; later versions are in the branch | Left out: never approved |
| `backlog/myra-adaptive-retrieval`, `docs/*` | Documents only | Left out |

Uncommitted files in other working folders are test probes, diagnostics and local port patches, plus a
mutation-testing copy; none is an approved feature. The stash of December 10 (focus ring, header link name)
was later implemented and reviewed. The original project folder has a separate, rewritten history; its
uncommitted December 4–5 Anam gateway edits are older than what the branch contains. Nothing was deleted.

No merge was performed, so there were no conflicts.

## DeepSeek

The latest backend work identified from Git as DeepSeek-built (case review, `ccbabaf`, and the earlier
December 7–8 persistence and support commits) is contained. DeepSeek itself was not run: a run bills the
owner's account, and its work is what is committed.

## Rollback points (local tags)

| Tag | Commit | Meaning |
|---|---|---|
| `rollback/approved-2026-12-13` | `2492831` | Start of integration |
| `rollback/preview-2026-12-11` | `1373781` | Preview before the December 13 changes |
| `rollback/baseline-5173` | `dc67bf6` | Earlier accepted baseline |

## Verification

1. Codex, on the exact integration commit in a clean copy: full tests, type check, build.
2. Claude review of the same commit.
3. Browser tests (both suites).
4. One live session, within the included-minute safeguards, by the owner in Edge.

Results are recorded in a later amendment. Until then the branch is **not verified**.

## Stable address

`http://localhost:5273/dashboard`, served from this code with local launch settings only (port, allowed
origins, preview banner, certificate trust). Those settings are not part of the branch.

## Open items

- Owner sign-in in Edge and a live conversation there.
- A lapsed sign-in shows "The live avatar is unavailable" (wording fix not approved yet).
- About four live starts remain before December 17 under the temporary allowance, with 10 minutes held.
- Merge into `main` needs the owner's approval.

# MYRA-L2-EXTRACT-ENGINE-01: partial checkpoint and blockers (2026-11-29)

Builder: Claude (assigned builder for this task). **This is not self-certification.** Nothing here is independently verified. No risk is closed. The engine is **not implemented**. Base: `44ac908d14e5f3526c9b40cc12369559af6d00e8`.

## Status: PARTIAL / BLOCKED

| CP (contract §12.10) | State | Commit |
|---|---|---|
| CP-0 dependency | Done (builder-checked) | `426fd7b` |
| CP-2 transport frame reader + strict body decode | Done, 17 targeted tests green (builder) | `26053f5` |
| CP-1 Job Object containment | **BLOCKED / incomplete.** Only a placeholder launcher and one RED test are committed (WIP) | this commit |
| CP-3 child, pre-scan, page states, oracle | Not started | — |
| CP-4 canonical text, matcher, schema | Not started | — |
| CP-5 parent lifecycle and integration | Not started | — |

## CP-0 dependency record

- `npm install --save-exact pdfjs-dist@6.5.438` set `package.json` to `"pdfjs-dist": "6.5.438"`, with no caret.
- Lockfile integrity for `node_modules/pdfjs-dist` is `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==`, which equals the contract value.
- Optional `@napi-rs/canvas` resolved to 1.2.1 (lockfile, `optional`), with platform packages at 1.2.1. It has not been loaded. A `--no-addons` proof is still owed (T-B1-14 / T-C-11).
- `engines.node` changed from `>=22.2.0` to `>=22.13.0`. The local Node is v26.13.0 and npm is 11.20.0.
- `npm audit` found 0 vulnerabilities after `npm ci` and again after the install. `npm audit signatures` did not complete within 180 s and was stopped. **Signature verification is not recorded.**

## Blocking finding 1: PDF.js interface (contract §13.1 "oracle sufficiency")

A throwaway probe (`.setup/`, not committed) inspected installed 6.5.438 with `fontExtraProperties: true` on a pdf-lib Helvetica/WinAnsi page:
- `Glyph.originalCharCode` **is present**. Codes 72/105/32/233/128/146 mapped to `H i ␠ é € ’`, and `isInFont` was true.
- The font export keys are `_inspectFont, ascent, defaultEncoding, defaultWidth, descent, differences, isMonospace, isSerifFont, isSymbolicFont, name, toFontChar, type, widths`, plus `isType3Font` and `missingFile`.
- **The resolved encoding name (`baseEncodingName`) is not exported.** It is set internally in `pdf.worker.mjs` (around line 42744) but is absent from `EXPORT_DATA_PROPERTIES` and `EXPORT_DATA_EXTRA_PROPERTIES`. Only the resolved 256-entry `defaultEncoding` glyph-name array is exported. It fills undefined WinAnsi codes with `bullet`, which differs from the published table.
- **`composite` is `undefined`, not `false`,** for a simple font, although it appears in the extra-properties list.

Under §13.1, the encoding name and `composite === false` are required. When a required property is absent, every page with text-showing operators settles `uncertain/font-inspection-unavailable`, so every document becomes `no-usable-text`, and §13.1 returns for re-review. I did not substitute an equivalence (for example, identifying the encoding by deep-comparing `defaultEncoding` against committed tables, or treating `undefined` as `false`), because that would be a contract change. **Reviewer/owner decision required.** Either accept a defined equivalence through a contract amendment, or accept the fail-closed result that no text is ever extracted.

## Blocking finding 2: compiled launcher is blocked by Smart App Control

- `JobLauncher.cs` compiled with in-box `csc.exe` (Microsoft Visual C# Compiler 14.8.10001.0, C# 5; .NET Framework v4.0.30319) to the gitignored `build/extraction-launcher/<srcsha16>/JobLauncher.exe`.
- Spawning it failed with `spawn UNKNOWN`. The Code Integrity Operational log recorded event 3077: node.exe "attempted to load ... JobLauncher.exe that did not meet the Enterprise signing level requirements" (policy `{0283ac0f-fff1-49ae-ada1-8a933130cad6}`), followed by event 3118, "Smart App Control Block". The host is Windows 10.0.26300.10075 (Windows 11 Home).
- **An unsigned compiled launcher cannot run on this host.** Signing it, or changing Smart App Control, is an owner/system decision and was not attempted.
- Alternative probe: `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <ps1>`, where the script runs `Add-Type -Path JobLauncher.cs` and then `[JobLauncher]::Main`.
  - With the full parent environment it **ran** and returned the stub exit code 16 in about 1,262 ms of wall time.
  - With `{SystemRoot}` alone, PowerShell failed: "Loading managed Windows PowerShell failed with error 8009001d".
  - Open items for the launcher ADR: the minimal launcher environment, still to be measured (it must never include `.env` values); whether PowerShell consumes stdin before the forwarded handle reaches the child; Add-Type temp-file writes; and about 1.3 s of startup inside the 5,000 ms budget.
- The build helper (`buildLauncher.mjs`) still targets the blocked `csc` form. It is committed as evidence of the attempt and is not a working launcher path.

## Committed WIP in this checkpoint (incomplete; contains one failing test)

- `apps/server/src/private/extractionLauncher/JobLauncher.cs` is a **placeholder** that returns 16 and contains no Job Object code.
- `apps/server/src/private/extractionLauncher/buildLauncher.mjs` is the csc build helper (blocked form).
- `apps/server/src/private/extractionContainment.test.ts` contains T-C-2, which is **RED for the wrong reason** (`spawn UNKNOWN` from Smart App Control, not from the stub's exit code). That is not valid RED evidence.
- `apps/server/src/private/testFixtures/containment/{hello,alloc,descendant,hang}.mjs` are synthetic child fixtures, unused beyond T-C-2.
- **`npm test` on this checkpoint is expected to fail** at T-C-2 on this host. The full suite was not run (Level 1).

## TDD evidence (CP-2), with exact commands

All runs used `npx vitest run apps/server/src/private/extractionTransport.test.ts` (vitest 4.1.12).
1. A stub returned `missing-result`. RED: 1 failed, with "expected 'violation' to be 'frame'". The minimal reader then went GREEN: 1 passed.
2. Ten more tests were added. RED: 8 failed, 3 passed. **T-T-1 (exact 4 MiB) and T-T-3 (1-byte fragmentation) passed on first run** because the minimal reader already handled them, so they are not prospective RED evidence. After the implementation: 11 passed.
3. Six T-T-9 decode tests were added against a stub. RED: 6 failed. After the implementation: 16 passed and 1 failed. The failure was a test-authoring defect: the `\u0041` escape had been written as a literal `A`. The test was corrected to build the backslash from its byte value, with no assertion weakened. GREEN: **17 passed (17)**.
4. `npm run typecheck` (tsc 5.7.2) printed no errors at `26053f5`.

Not covered by CP-2: T-T-2's allocation spy covers only the reader, and T-T-8 (aggregate bound), T-T-11 to T-T-13 and the integration with the child and launcher are not done.

## Fixtures

The independent fixtures worktree (separate local worktree, branch `feature/myra-l2-independent-fixtures`, commit `61c6ce4`) was listed read-only and was not modified or used yet.

## Not done or not claimed

- No PDF.js extraction, page states, oracle, matcher, schema, lifecycle or precedence work, and no exactly-once settle.
- No Job Object containment. There is no `--no-addons` or `eval` proof, no permission-model decision and no ADR.
- No full regression run. Nothing is verified independently.

## Owner/reviewer decisions needed

1. The PDF.js missing encoding-name and `composite` exports (finding 1): approve a contract amendment defining an equivalence, or accept the fail-closed `no-usable-text` result.
2. The launcher form under Smart App Control (finding 2): adopt the PowerShell Add-Type launcher through an ADR, which needs a measured environment and stdin behavior, or approve signing a compiled launcher.

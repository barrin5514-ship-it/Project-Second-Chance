# Native-containment flake and browser teardown — investigation (2026-12-06)

Both issues appeared only in independent-verifier runs. This record states the evidence and the disposition; no
assertion, containment check or product safeguard was changed.

## 1. Native containment: `launcher handle duplication error 6`

**Symptom.** One verifier full-suite run failed
`extractionNativeIndependent.test.ts > independent native containment > launcher death creation-return leaves no
orphan and never inherits the control/job handles` with
`Exception calling "Run" with "4" argument(s): "launcher handle duplication error 6"` from
`apps/server/src/private/testFixtures/containment/native-observer.ps1:117` (thrown at line 60).

**What the observer does.** It opens the launcher process, snapshots its handle table (`Handles(l)`), and for each
snapshot entry calls `DuplicateHandle(l, raw.Value, GetCurrentProcess(), …)`. Error 6 is `ERROR_INVALID_HANDLE`: the
handle value recorded in the snapshot is no longer valid at duplication time. That is the expected behaviour when a
process closes handles between the snapshot and the duplication — which is exactly what the *launcher death*
scenario does concurrently. Line 60 deliberately tolerates `ERROR_NOT_SUPPORTED` (50, kernel object types that cannot
be duplicated) but not a vanished handle (6).

**Why it is environmental, not a product defect.** The launcher code that creates the job and control handles
(`extractionLauncher/launcher.ps1:175-236`) is unchanged by any recent commit; the failing commit changed no native
code. The same test file passes **18/18 twice in isolation** on this tree, and a clean full builder suite passes
**1,853/1,853**. The failure has appeared once in one verifier environment and not in the identically committed
builder runs. It is a handle-snapshot race whose probability rises when the launcher is torn down quickly under a
loaded or sandboxed verifier.

**Disposition: investigated, not patched.** The observer is security evidence for the containment guarantee; changing
it unilaterally to skip vanished handles could soften the very check it performs. A correct future change would be a
bounded re-snapshot (retry the enumeration once when `DuplicateHandle` returns 6, keeping every existing assertion)
and would need its own review. Until then the test remains as strict as it is; a verifier run that hits the race must
be re-run uncontended, which the project's coordination rules already require.

## 2. Browser teardown: results printed, no natural exit

**Symptom.** Verifier browser runs printed complete results and then stalled in Playwright's `webServer` teardown,
so no natural exit code existed.

**Fix (already merged, `5fb64f1`).** `playwright.config.ts` honours `PSC_E2E_EXTERNAL_SERVER=1`: the caller starts the
API and web servers under its own process control and Playwright skips `webServer`. Default behaviour, projects,
assertions, timeouts and retries are unchanged. With that mode the builder and the verifier both obtained
**73 passed / 0 failed / 3 skipped with a natural exit 0**, and the final verification run needed no intervention.

**Disposition: resolved and verified.** The remaining skip cases are project targeting only: two legal
back/forward-cache tests run in the full Chromium channel and passed there; one desktop picture-in-picture companion
test is skipped on the narrow project. Narrow-project execution of those three behaviours stays unverified and is
reported as such.

# Render Blueprint: automatic PSC_PUBLIC_ORIGIN — December 15, 2026

Owner-authorized preparation. This is a configuration change only. It does not authorize publication or deployment, and it changes no application code.

## Change

In `render.yaml`, only the `PSC_PUBLIC_ORIGIN` entry changed. It was `sync: false`, a value the owner would type into Render. It is now a self-reference to the service's own Render-provided URL:

```yaml
      - key: PSC_PUBLIC_ORIGIN
        fromService:
          type: web
          name: project-second-chance
          envVarKey: RENDER_EXTERNAL_URL
```

Every other line is unchanged:
- free plan, `branch: main`, `autoDeployTrigger: "off"`;
- build, start and health-check commands;
- `PSC_SESSION_SECRET` generated;
- every credential and the Anam persona stay `sync: false` placeholders with no value.

No spending caps or conversation time limits were added.

## Sources checked on December 15, 2026

- https://render.com/docs/blueprint-spec:
  - The `fromService` form uses `type`, `name` and `envVarKey`.
  - "To self-reference, provide the service's own `name`."
  - `RENDER_EXTERNAL_URL` is not on the list of default variables that cannot be self-referenced.
  - Referenced values update on each Blueprint sync.
- https://render.com/docs/environment-variables: for a web service, `RENDER_EXTERNAL_URL` is the full `onrender.com` URL. The doc's example is `https://myapp.onrender.com`, with https and no trailing slash.
- https://render.com/schema/render.yaml.json:
  - An envVars item `{key, fromService}` matches `envVarFromService`.
  - `fromService.type` enum includes `web`.
  - `envVarKey` is a string.
  - `plan: free` and `autoDeployTrigger: "off"` are valid.

The schema check was a reading of the schema. No schema validator was run, because no YAML or JSON-schema library is a project dependency, and nothing was installed.

## Compatibility with the server

`parsePublicOrigin` (`apps/server/src/security/hostedConfig.ts`) requires an https origin with no path, query, hash or trailing slash. The documented `RENDER_EXTERNAL_URL` format meets that requirement.

**Not verified:** the value Render actually supplies on a real deploy, and Render's behaviour when the onrender subdomain is disabled. No deployment was made.

## TDD

Test: `apps/server/src/deploy/renderBlueprint.test.ts`. It does line-based checks of `render.yaml`, because no YAML parser is a dependency.

- **First run, before the change:** 2 failed / 4 passed.
  - The intended failure: `PSC_PUBLIC_ORIGIN` received `sync: false`.
  - A defect in the test itself: it expected `    type: web`, but the file has `  - type: web`.
- The test defect was fixed.
- **RED, before the change:** `npx vitest run --project server apps/server/src/deploy/renderBlueprint.test.ts`
  - 1 failed / 5 passed.
  - Expected the `fromService` lines; received `sync: false`.
- **GREEN, after the change:** 6/6.

## Builder verification (working tree, December 15, 2026)

| Check | Result |
|---|---|
| `npx vitest run --project server apps/server/src/deploy/renderBlueprint.test.ts` | 6/6 passed |
| `npm run typecheck` | exit 0 |
| `npm run check:publication` | exit 0 |
| `npm run test:publication` | 12 passed, 0 failed |
| Full `npx vitest run` | **INCOMPLETE, with 3 FAILURES.** Details below. |

**Full-suite run in detail**
- Started 21:41:49 EST.
- It overlapped typecheck and the publication checks, and from 21:51 EST also an independent Codex diagnosis run on this machine.
- `server-native` `extractionEngine.test.ts`: 45 tests, 3 failed:
  - "standard Helvetica … stays within the 8,000 ms budget" (8,214 ms; `[CP-5 e2e] helvetica ms=8209`);
  - "T-B4-1 50 pages → ready; 51 pages → child-reported too-large/pages" (8,394 ms);
  - "T-C-9 a missing launcher → launcher-unavailable, not degraded; the next call with the valid launcher succeeds" (9,133 ms).
- The log stopped changing at 21:43:37 EST.
- The run was stopped at 21:54:15 EST, so that later extraction checks would not compete with it for the machine. It produced no final totals.
- The log was preserved outside the repository.

**What this does and does not show**
- These failures are not classified as harmless.
- The overlapping load is a possible factor, but it is not established as the cause.
- An earlier builder full run on the parent change passed 4,536/4,536 with no parallel load.
- No time budget, assertion or behaviour was changed.

## Related observation, not established as a cause

The independent Codex round-13 diagnosis reported, in its log, that on unchanged `24facfb` the extraction launcher in its clean scratch copy disappeared at 21:52:44 EST while the scratch folder remained.

Two possible causes were checked, read-only. Neither is the cause:
- **This project's tests and scripts.** None of them deletes the in-tree `extractionLauncher/launcher.ps1`. Tests only copy or write launchers inside their own `mkdtemp` folders.
- **Windows Defender.** It reports no detections and no 1116–1119 events in the last three days.

The cause is not established.

The Codex process exited with code 1 at 21:54:14 EST, about one second before the builder's suite was stopped. Its last error was "code-mode host closed its stdout". It cannot be ruled out that stopping the builder's suite affected it.

## Status

This is a **provisional checkpoint**. It is not a PASS and not approved for publication or deployment. Independent Codex verification of the exact sanitized commit is pending in the separate, unpublished reviewer folder.

## Publication-check correction before verification

The builder's first local commit of this change was `6e0a287`. It was never pushed or reviewed.

That commit was made after `npm run check:publication` had **failed**: an absolute local path in this note triggered `absolute-user-path`. The failure was missed because the command chain passed the check's output through `tail`, which returned exit 0.

The path was removed. `npm run check:publication` was rerun and returned exit 0. The local commit was then amended, so `6e0a287` is not part of the checkpoint.

## Amendment — December 16, 2026: qualification of "Neither is the cause" (Codex round 14, MEDIUM)

The sentence "Two possible causes were checked, read-only. Neither is the cause:" in the section "Related observation, not established as a cause" overstates what those checks showed. It is left above as originally written.

What the checks actually showed:
- **Project tests and scripts:** a source inspection found no code that deletes the in-tree launcher. An inspection does not identify what removed the file, and it does not conclusively rule this possibility out.
- **Windows Defender:** no detection events were found. The absence of events does not conclusively rule Defender out either.

Neither check established a cause, and neither excluded one. The cause of the launcher disappearance remains **not established**.

Codex round 14 also reported the following. Its clean, one-at-a-time runs of the four extraction test files and of the full server and native suites passed on both 24facfb and 7b7c5f2, and no launcher disappearance occurred during them. Those passes do not explain the earlier failures, and they do not make them harmless.

# Upload validation busy mapping — builder evidence — 2026-12-07

Branch: `feature/backend-save-resume-2026-12-07`
HEAD at start: `671e4d2` (`feat(anam): server-side live-session usage guard`); working tree clean before this task.
Owner directive: 2026-12-07. This is **builder evidence**, not independent verification, owner acceptance,
merge approval or a production-security claim. No commit, push, merge or deployment was made. No `.env` file
was read and no data outside synthetic test fixtures was used.

## Defect and scope

`validateUpload` converted every non-`UploadValidationError` parser failure into
`UploadValidationError('invalid')`, so a `PdfValidationError` with reason `timeout` (3 s worker deadline) or
`unavailable` (worker-capacity limit) became `400 {"error":"invalid-upload"}`. A valid PDF was therefore reported
as a bad file on a busy computer. The only route that calls `validateUpload` is:

- `POST /api/cases/:caseId/documents` in `apps/server/src/private/privateRoutes.ts`.

The router-level error middleware in the same file also renders `UploadValidationError`, so both paths were updated
with one shared mapper for consistency.

## BMAD path actually followed

The installed `bmad-build` skill was loaded and its render command was run **exactly once**:

```
uv run --no-cache "{project-root}/_bmad/scripts/render_skill.py" --project-root "{project-root}" --skill "{skill-root}"
```

Result: **exit 1**, no rendered workflow. Output (absolute path redacted for publication safety):

```
HALT: corrupt existing generation {project-root}\_bmad\render\bmad-build\projectsecondchance-e94a64da7001\32f63c374c7775027256: [Errno 13] Permission denied: '{project-root}\_bmad\render\bmad-build\projectsecondchance-e94a64da7001\32f63c374c7775027256\manifest.json'
```

The already-rendered workflow used by the previous usage-guard task was not reachable either: this session was denied
read access to that generated directory. The Windows ACL repair skill requires an unconfined run, but approval prompts
are disabled in this session, so the path was left **undiagnosed** and was not repaired.

Per the skill's HALT rule, no workflow source was executed and no BMAD spec/review/presentation artifact is claimed.
The BMAD one-shot steps (`step-01`, `step-02`, `step-oneshot`) were **not** performed; this build is labelled
**not BMAD**. Mandatory project TDD was followed manually instead.

## Test-runner environment

The normal Vitest CLI is blocked by the sandbox:

```
npx vitest run apps/server/src/private/uploadValidation.test.ts --no-cache --maxWorkers=1
```

Result: **exit 1, no test executed**. Vite config loading failed with `Error: spawn EPERM` (esbuild child process).
This is a harness limitation, not a product assertion.

The same repository-ignored harness used by the previous TDD task (`.setup/tdd-run/`) was used: `tsc` compiles the
real TypeScript tests, then the real Vitest test files/assertions run from compiled JavaScript with worker threads and
a patch for Vite's `net use` probe. The patch and harness do not touch product code. A focused tsconfig
(`.setup/tdd-run/tsconfig.upload.json`) was added for these files. The compiled PDF worker
(`pdfValidationWorker.mjs`) was copied next to the compiled route test because `tsc` does not copy `.mjs` assets.

```
npx tsc -p .setup/tdd-run/tsconfig.upload.json
Copy-Item 'apps\server\src\private\pdfValidationWorker.mjs' '.setup\tdd-run\out\private\pdfValidationWorker.mjs' -Force
node --require .\.setup\tdd-run\patch.cjs node_modules\vitest\vitest.mjs run .setup\tdd-run\out\private\privateRoutes.test.js --config .setup\tdd-run\vitest.config.mjs --no-cache --maxWorkers=1 --configLoader native --pool=threads
```

Runtime: Windows, Node `v26.13.0`, npm `11.20.0`, Vitest `4.1.12`. These are **not** normal Vitest CLI results; the
committed TypeScript tests remain the verification target, and independent verification must re-run them with the
project's normal command in an unrestricted environment.

## RED — behavior test observed failing before the fix

One behavior test was added first at the real HTTP boundary:

`reports a valid PDF as validation-busy, not invalid, when the parser deadline expires`

It creates a valid one-page PDF, configures the test router with a `0 ms` parser deadline (the existing test-only
override), performs the authenticated/CSRF upload, and asserts `503`, `{"error":"validation-busy"}`,
`Cache-Control: no-store`, and an empty document list.

The first harness run without the copied worker had 7 failures because the compiled worker file was absent; that was a
harness setup error, not RED evidence. After copying the unchanged worker, the baseline was clean (12/12 existing
tests passed), and the new test failed for the intended reason:

```
Test Files  1 failed (1)
Tests       1 failed | 12 passed (13)
FAIL  ... > reports a valid PDF as validation-busy, not invalid, when the parser deadline expires
AssertionError: expected 400 to be 503
- Expected
+ Received
- 503
+ 400
```

At that point the route answered `400 invalid-upload` because `validateUpload` discarded `PdfValidationError('timeout')`.
No existing assertion was changed or weakened.

## Implementation (minimum)

- `apps/server/src/private/uploadValidation.ts`
  - `UploadValidationError.code` now accepts `'busy'` (message `validation-busy`).
  - The parser catch maps `PdfValidationError` reasons `timeout` and `unavailable` to `'busy'`. Every other parser or
    image failure still maps to `'invalid'`; `too-large` is unchanged.
  - The worker deadline (3,000 ms), worker memory cap (64 MiB) and worker limit (4) were **not** changed.
- `apps/server/src/private/privateRoutes.ts`
  - Added one mapper used by both the upload route catch and the router error middleware:
    - `too-large` → `413 {"error":"payload-too-large"}`
    - `busy` → `503 {"error":"validation-busy"}` plus explicit `Cache-Control: no-store`
    - otherwise → `400 {"error":"invalid-upload"}`
  - Publication still happens only after validation returns success; the failing paths never call `createDocument`.

## GREEN — focused and repeat runs

| Test file | Result | Exit |
| --- | --- | --- |
| `privateRoutes.test.js` (timeout, unavailable, invalid, and all prior route tests) | **15 passed / 15** | 0 |
| `privateRoutes.test.js`, repeat 1 | **15 passed / 15** | 0 |
| `privateRoutes.test.js`, repeat 2 | **15 passed / 15** | 0 |
| `privateRoutes.test.js`, repeat 3 | **15 passed / 15** | 0 |
| `uploadValidation.test.js` | **12 passed / 12** | 0 |
| `uploadValidation.pdfTimeout.test.js` | **3 passed / 3** | 0 |
| `privateHardening.test.js` | **37 passed / 1 failed (38)** | 1 |
| `npx tsc --noEmit -p tsconfig.json` | typecheck | 0 |

New coverage:

- Real `0 ms` worker deadline through the real `validateUpload` → real worker → route mapping: `503 validation-busy`,
  `no-store`, nothing listed.
- Real `PdfValidationError('unavailable')` injected at the worker boundary: `503 validation-busy`, `no-store`,
  nothing listed.
- Corrupt PDF with a valid `%%EOF` (real parser `invalid` outcome): still `400 invalid-upload`, nothing listed.
- Existing route tests still cover spoofed content `400` and oversize `413`.

### Unrelated `privateHardening` failure (reported, not hidden)

The only failure in `privateHardening.test.js` is the pre-existing junction-escape test:

```
FAIL ... > reconciliation stays inside managed files > does not follow a directory junction under blobs
AssertionError: expected false to be true
```

`privateStore.ts` is untouched by this change. An independent environment probe showed this sandbox reports a Windows
junction as a directory, unlike the normal environment in prior verification evidence:

```
node v26.13.0
{"readlink":"EINVAL","lstatDirectory":true,"lstatSymbolic":false,"statDirectory":true,"canaryExists":true}
```

Because `reconcile()` uses `lstat(...).isDirectory()`, that sandbox behavior makes it traverse the junction. The test
was **not** changed or weakened, and this is not attributed to the upload fix. It needs independent verification in a
normal environment; this report does not claim that junction protection passed here.

## Exact response contract

For `POST /api/cases/:caseId/documents` after auth, ownership, CSRF/Origin, multipart and body-limit handling:

| Outcome | Status | Body | `Cache-Control` | Stored |
| --- | --- | --- | --- | --- |
| Parser `timeout` or `unavailable` | `503` | `{"error":"validation-busy"}` | `no-store` | Nothing |
| Genuinely invalid content/filename/type/page count | `400` | `{"error":"invalid-upload"}` | `no-store` (`/api/cases` middleware) | Nothing |
| File over 5 MiB (`UploadValidationError('too-large')` or multer file-size limit) | `413` | `{"error":"payload-too-large"}` | `no-store` | Nothing |
| Successful validation | `201` | `{"document":{...}}` | `no-store` | Encrypted document |

Unchanged limits: 5 MiB file, 50 PDF pages, 3,000 ms PDF parser deadline, 64 MiB worker old-generation cap,
4 tracked parser workers, 2 concurrent uploads per user, 30,000 ms upload response window. The `408` upload-window
response remains `invalid-upload`, as before; this fix does not raise deadlines or bypass validation.

## Files changed

- `apps/server/src/private/uploadValidation.ts`
- `apps/server/src/private/privateRoutes.ts`
- `apps/server/src/private/privateRoutes.test.ts`
- `docs/evidence/UPLOAD-VALIDATION-BUSY-2026-12-07.md`

Harness-only, ignored and not product source: `.setup/tdd-run/tsconfig.upload.json` (plus compiled output under
`.setup/tdd-run/out/`). No file under `apps/web` was changed. No dependency was added or upgraded.

## Publication checks (attempted, blocked)

Per `AGENTS.md`, both commands were run before staging any evidence:

```
npm run check:publication
npm run test:publication
```

Both exited **1** before scanning, because the sandbox forbids child processes:

- `check:publication`: `Error: spawnSync git EPERM` from `scripts/check-publication-safety.mjs`.
- `test:publication`: `Error: spawn EPERM` from Node's test runner.

No publication PASS is claimed and no history scan was run. The scanner's exact content/path rules were applied in
process to the four changed files without spawning a child: **0 findings**. This is partial, not the full
tracked/untracked repository check. No absolute user-profile path, credential or environment/private-data path was
introduced; commands use relative paths and `{project-root}`. The required publication checks still need an
unrestricted run before publication.

## Limits

- Builder evidence only; independent testing, independent review and owner merge approval remain separate gates.
- The normal Vitest CLI and the BMAD renderer were blocked in this session, as described above.
- The junction failure above is an environment-sensitive pre-existing suite result, not a passing security claim.

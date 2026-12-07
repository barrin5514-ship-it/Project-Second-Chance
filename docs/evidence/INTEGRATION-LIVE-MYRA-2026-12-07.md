# Integration and controlled live Myra test — 2026-12-07

Recorded by Claude. This is not owner acceptance, protected-branch merge approval, deployment or a
production-readiness claim. Nothing was pushed.

## Integration

Owner-authorized local merges into `integration/e1-s3-ui-2026-12-05`, both `--no-ff`:

- `39efc82` — screens (`feature/ui-myra-experience-2026-12-06` at `9daeb1b`)
- `fa30de9` — saved legal resources server (`feature/backend-resources-2026-12-06` at `2e9c537`)

## Verification of `fa30de9`, clean detached copy, no uncommitted overlay except ports for the browser run

| Check | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm test`, first run | **exit 1: 7 failed, 1962 passed (1969)** |
| `npm run build` | exit 0 |
| Browser suite (ports moved to 5273/3101) | exit 0: 106 passed, 4 skipped |
| The two failing files alone | exit 0: 113 of 113 |
| `npm test`, second run | exit 0: **147 files, 1969 of 1969** |

First-run failures: one in `extractionEngine.test.ts` (50-page document reported `failed`) and six in
`extractionRoutes.test.ts` (upload answered 400 instead of 201). The first run overlapped a DeepSeek
session, other test runs and a review agent; the second ran with no other heavy work.

Cause of the six, from source: PDF upload validation allows 3 seconds in a worker and maps a timeout to
the same 400 as an invalid file. This is read from the code, not observed in the failing run.

Open product risk (not changed): on a busy computer a valid PDF can be refused as invalid.

## Owner-review application

Started from the integration workspace on `127.0.0.1:5173` / `3001` with the Anam key loaded by path.
Startup log reported saved-persona mode. No key value was read, printed or copied by Claude.

## Controlled live Myra test (owner-authorized, one session, three-minute limit)

- Allowance before, from the Anam dashboard (owner signed in): Free plan, 22 of 30 minutes used, no live
  session.
- Input: one typed question and one computer-generated spoken question, both stating they are fictional.
  A throwaway `example.test` account was registered on the local app.

| Observation | Result |
| --- | --- |
| Session token requests | one |
| Connected | about 6 seconds after Start |
| Video | 576 x 384, advancing |
| Audio received | one track, non-silent |
| Greeting | captioned |
| Typed question | answered with general steps, captioned |
| Spoken question ("will I win my case") | transcribed; **Myra's answer was not observed** before the run ended |
| End button | **NOT TESTED** — the test script matched the wrong button and closed the browser |
| Provider session after browser closed | closed: duration 1:15, outcome "User left", no live session |
| Allowance after | 24 of 30 used, 6 left; resets 2027-01-02 |

The dashboard showed the session as still live for a short time after the browser closed.

Not tested live: End control, refusal to predict an outcome, navigation and drafting confirmations,
Spanish speech, minimise and navigate during a call.

Usability defect found: during a call the open provider-details block pushed Myra's face and captions out
of view when typing. A fix is on the screens branch, not in this commit.

## Remaining allowance risk

Six free minutes must cover testing, the 2026-12-16 recording and the 2026-12-17 presentation. Sessions
started from the Anam dashboard also use them. No paid plan or overage is authorized.

## Actual BMAD, BGLAD and agent use up to this record

- BMAD 6.12.4: Claude rendered `bmad-build` and followed its one-shot path for the saved-resources screen,
  with one review subagent. DeepSeek's first render failed on a sandbox permission and its save-and-resume
  work is labelled not BMAD; Claude rendered the workflow for DeepSeek's follow-up.
- BGLAD: `preflight` only. The `run` pipeline has not been executed.
- The Myra standby, live-interaction and low-data requirements were not found in the repository. Nothing
  was written in their place.

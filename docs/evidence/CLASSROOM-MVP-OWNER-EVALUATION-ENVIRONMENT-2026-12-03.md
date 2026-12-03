# Owner hands-on evaluation environment — classroom MVP (2026-12-03)

Status: **evaluation-environment record only.** Synthetic-only, local, nonpublic. It is **not final classroom acceptance, owner acceptance, teacher confirmation or production readiness**. Accepted baselines remain backend `4c60089`, UI `4843b34`, frozen fallback `e6a4316`; optional mocked preview UI `70f2865`.

## 1. Running environment

| Role | Commit | Process | URL | Observed |
|---|---|---|---|---|
| Accepted backend | `4c60089` | PID **31692** | `http://127.0.0.1:3001` | Health check **200** (fictional-demo mode); disposable synthetic runtime |
| Accepted UI baseline | `4843b34` | PID **42844** | `http://127.0.0.1:5173` | **200** |
| Optional mocked Myra preview | `70f2865` | separate UI process after baseline (same `http://127.0.0.1:5173`) | only after stopping baseline UI | Clearly labelled simulated; immediate fallback |

- No real records, live provider, external vendor service or owner runtime data.
- The optional preview cannot run simultaneously with the accepted UI on the same accepted API origin; switch only after the accepted baseline walkthrough, with the preview started as an explicitly simulated separate UI on the same port after the baseline UI is stopped.
- The preview must display simulated/no-provider/no-messages-sent disclosure; if it fails, return immediately to the accepted baseline.

## 2. External evaluation scenario files (not committed)

- `OWNER-EVALUATION-SCENARIO.txt`
- `Synthetic-Employment-Notice.pdf`
- Located under the owner-evaluation folder; **external to the repository and intentionally not committed**. They contain fictional account/case/PDF material only.

## 3. Evaluation flow

1. Start accepted backend `4c60089` and accepted UI `4843b34`; confirm health 200/200.
2. Use the fictional scenario to create a synthetic account/case and upload `Synthetic-Employment-Notice.pdf`.
3. Review extracted details, provenance, confirm/correct; review document/dashboard/Myra surfaces.
4. Exercise employment guidance and actionable next steps; verify copy-only draft/no send/file and synthetic/legal-information boundaries.
5. Check privacy/consent behavior, keyboard/focus, responsive layout and reduced motion where feasible.
6. Optionally switch to mocked preview UI `70f2865` only after the accepted baseline walkthrough; keep simulated disclosure visible; verify safe fallback; switch back if anything fails.
7. Complete owner walkthrough sign-off in `CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`.

## 4. Stop and cleanup (after evaluation)

- Stop **only the owned evaluation processes**: backend PID **31692** and accepted UI PID **42844** (plus any separately started preview UI). Verify process identity/command line before stopping; do not terminate unrelated processes or reuse PIDs blindly.
- Confirm ports **3001** and **5173** are released.
- Remove the disposable synthetic runtime directory used by the backend.
- Do not leave provider credentials, runtime data, screenshots containing owner paths/keys or real records.
- If a port is occupied, stop only a process you started; otherwise use the frozen fallback and report the conflict.

## 5. Current decision/status boundary

- Owner walkthrough: `docs/planning/CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md` (commits `647b22d`/`cf0699`); presentation script `docs/presentation/CLASSROOM-MVP-5MIN-PRESENTATION-AND-VIDEO-SCRIPT-2026-12-03.md` (5–6 minutes + 2-minute video).
- **OD-57 conditional technical acceptance retained**; **final classroom MVP acceptance has not been granted**; teacher confirmation pending.
- Production readiness remains separate/undated: **PDF containment HIGH**, **EXP-05 OPEN/HIGH**, encrypted recovery/backups/no-resurrection, epoch/CAS, publication history, provider authorization and full security verification remain OPEN. No EXP-05/key/restore/pruning authorization; PDF child-process evaluation remains evaluation-only.
- Preserved `4c60089`/`4843b34`/`e6a4316`; all gates remain OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

## Draft silent storyboard video (external, 2026-12-03)

- **Location:** owner-evaluation folder, external to the repository; **not committed**.
- **Specs:** 1280×720 VP9 WebM, exactly **2:00**, **1 fps**, **763,635 bytes**, generated from the approved storyboard frames; **no audio/narration**.
- **Status/limitations:** draft silent storyboard only — **not the final video and not presentation acceptance**. Final narrated/screen-recorded 2-minute video remains pending owner/demo capture. The bundled media tool lacks mp4/concat muxers; **no external installs** were performed.
- Other evaluation artifacts (feedback form, `OWNER-EVALUATION-SCENARIO.txt`, `Synthetic-Employment-Notice.pdf`) remain external/non-committed. Committed presentation deck `f503c7c` (7 slides, 16:9); owner environment PIDs 31692/42844 on 3001/5173 healthy, awaiting Step 1 feedback; no runtime/design changes; OD-57 conditional technical acceptance retained; final owner/teacher acceptance pending; production EXP-05/PDF containment OPEN.

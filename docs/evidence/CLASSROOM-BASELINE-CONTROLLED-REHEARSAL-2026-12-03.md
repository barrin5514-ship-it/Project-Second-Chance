# Controlled classroom baseline rehearsal — accepted UI `4843b34` (2026-12-03)

Status: **builder-executed controlled rehearsal**. Synthetic-only, local, no real records/provider. This is not independent verification, owner acceptance, classroom MVP acceptance or production readiness.

## Purpose

Rehearse the accepted classroom UI baseline in an isolated local worktree to support Friday Option C and the Dec 15 classroom target, without changing accepted commits.

## Setup

- UI worktree: an isolated accepted-baseline worktree at exact accepted UI **`4843b34701848d1ab5fa9edd3e961d418d23b9b5`**, clean.
- Preinstalled dependencies via directory junction; preinstalled Playwright browser cache used; no installs/downloads.
- Main browser E2E config starts its own isolated synthetic API/UI webServers; disposable runtime under `test-results/e2e-runtime-*`; no owner runtime, provider key or real data.
- Ports 3001/5173 free before start and free after completion.

## Result

Command: `npm.cmd run test:e2e` in the accepted baseline worktree.

- **88 passed**
- **2 skipped** (existing narrow-viewport back/forward-cache cases; not failures)
- **0 failed**
- Duration **2.2 minutes**
- Exit code **0**
- No provider/live external contact; no owner runtime; no lingering test listeners; synthetic-only.

Covered by the accepted baseline suite includes authentication/account switching, private synthetic case upload/download/deletion, legal information/source labeling, Myra/legal safety, privacy/security boundaries, responsive narrow viewport exercises, and no-external-origin checks.

## What this establishes

- The accepted baseline can be started and exercised end-to-end in a clean isolated environment with the existing synthetic browser suite.
- No functional regression was observed in this controlled rehearsal.
- Friday Option C can use the accepted baseline as the primary demonstration with a prepared fallback.

## What this does not establish

- Full independent Codex verification of this specific run (accepted baseline had prior independent PASS; this rehearsal is builder-executed).
- Owner/teacher classroom acceptance.
- Complete accessibility/screen-reader audit.
- Production readiness; PDF containment HIGH and EXP-05 remain OPEN.
- A live provider/avatar workflow (not authorized).

## Baseline/fallback

- Backend `4c60089`, UI `4843b34`, frozen fallback `e6a4316` remain preserved.
- Optional mocked conversation preview UI `70f2865` must be clearly labelled simulated and rehearsed separately; immediate fallback to accepted baseline if it fails.

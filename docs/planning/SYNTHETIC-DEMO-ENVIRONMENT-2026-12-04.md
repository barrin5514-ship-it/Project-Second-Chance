# Synthetic demo environment â€” seed and reset (2026-12-04)

## What exists

A local synthetic account contains six isolated fictional cases and **18 clearly labelled synthetic PDF documents** at the running local API:

| Case | Jurisdiction | Documents |
|---|---|---|
| Fictional employment denial â€” Jordan | Georgia | 3 |
| Fictional court notice â€” Marcus | Georgia | 3 |
| Fictional expungement inquiry â€” Taylor | Nebraska | 3 |
| Fictional reentry plan â€” Alex | Georgia | 3 |
| Fictional housing denial â€” Morgan | Nebraska | 3 |
| Fictional supervision requirements â€” Cameron | Georgia | 3 |

Every PDF prints `PROJECT SECOND CHANCE - FICTIONAL SYNTHETIC DOCUMENT`, a case-specific synthetic description and the boundary â€œNo real person, case, provider or outcome is represented.â€

The account is a single synthetic classroom account with six separately owned cases. **Six separate backend user accounts are not yet seeded**; the current auth registration limit is five accounts per IP per hour, and creating six accounts safely needs a dedicated demo-seed path or a staged run. Case-level ownership and access isolation are enforced by the existing API.

## Seed/reset commands

The script uses only the local HTTP API, never the database, provider or owner runtime directly:

```powershell
$env:PSC_DEMO_PASSWORD='choose a synthetic passphrase of at least 15 characters'
$env:PSC_DEMO_ORIGIN='http://127.0.0.1:5173'
node scripts/seed-synthetic-demo.mjs            # creates only if the demo account has no cases
node scripts/seed-synthetic-demo.mjs --reset    # deletes the demo account's six cases and reseeds
```

Optional:
- `PSC_DEMO_API_URL` defaults to `http://127.0.0.1:3001` and is restricted to loopback HTTP.
- `PSC_DEMO_EMAIL` defaults to `classroom.demo@example.test`.

The script verifies the final case count and document count before reporting success. A successful run on 2026-12-04 reported:

```
Reset removed 6 synthetic case(s).
Seeded and verified 6 isolated fictional cases and 18 synthetic PDF documents for classroom.demo@example.test.
```

## Local access

The seeded credentials are stored outside the repository outside the repository in the owner workspace, in `SYNTHETIC-DEMO-CREDENTIALS-2026-12-04.txt` so they are not committed or published. They are fictional and must never be reused for a real account.

The running local API was started from a separate extraction worktree, so the script targeted its loopback API rather than assuming a runtime database path. The authoritative backend repository contains the script and documentation but was not restarted.

## Still outstanding for the full synthetic requirement

- **Six separate backend user accounts** (currently one synthetic account with six isolated cases).
- Reviewed/unreviewed extraction states, conversations, resources, notifications, tasks, progress and activity are represented in the frontend synthetic gallery but are **not persisted as backend demo records** yet.
- Real screenshot/scan image documents (the seeded files are valid synthetic PDFs).
- A classroom reset control exposed in the UI (current reset is a local script).
- Independent verification of the seed/reset path against a disposable API instance; the successful run above is builder evidence.
- The running APIâ€™s code checkout differs from the authoritative backend branch; reconcile before final acceptance.

No real records, provider calls or paid resources were used.

## Six-account seeding update — 2026-12-04

- `scripts/seed-six-demo-accounts.mjs` was added. It logs in or registers each synthetic account through the normal `/api/auth` routes, resets the primary demo account’s cases, creates one isolated fictional case and three synthetic PDFs per account, and verifies each document count.
- Successful first phase: **5 separate accounts** (`classroom.demo`, `marcus.demo`, `taylor.demo`, `alex.demo`, `morgan.demo`), each with one case/3 PDFs = **15 documents**.
- The sixth registration (`cameron.demo`) hit the normal registration limiter (5 per hour per IP). **No bypass was attempted.** A delayed rerun is scheduled after the normal rate window; it will reset/reseed all six and register the sixth.
- The initial single-account gallery is no longer the current state; the production-facing account is now one of the six.
- Credentials are synthetic and stored outside the repository; never reuse for a real service.

## Final six-account verification — 2026-12-04 18:51

- All six synthetic accounts now exist and authenticate successfully: classroom, marcus, taylor, alex, morgan and cameron.
- Each account has exactly one isolated fictional case and three synthetic PDFs; total **6 cases / 18 documents**.
- The sixth account was registered after the ordinary per-IP rate window. No limiter bypass, server restart, alternate origin or authentication change was used.
- Evidence: `docs/evidence/SIX-ACCOUNT-SYNTHETIC-ENVIRONMENT-2026-12-04.md`.
- Credentials remain outside the repository. This is builder verification, not an independent acceptance gate.

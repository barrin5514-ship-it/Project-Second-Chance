# Six-account synthetic classroom environment — verified 2026-12-04

## Result

Six separate synthetic accounts are now seeded through the normal authentication and registration routes. Each account is isolated and owns one fictional case with three synthetic PDF documents.

Verified via authenticated API reads at 2026-12-04 18:51 America/New_York:

| Account | Synthetic case | Cases | Documents |
|---|---|---:|---:|
| classroom.demo@example.test | Fictional employment denial — Jordan | 1 | 3 |
| marcus.demo@example.test | Court notice — Marcus | 1 | 3 |
| taylor.demo@example.test | Expungement — Taylor | 1 | 3 |
| alex.demo@example.test | Reentry — Alex | 1 | 3 |
| morgan.demo@example.test | Housing — Morgan | 1 | 3 |
| cameron.demo@example.test | Supervision — Cameron | 1 | 3 |

**Totals: 6 accounts, 6 isolated cases, 18 synthetic PDFs.**

Each account login returned HTTP 200 and each case document read returned exactly three documents. No cross-account case access was attempted or observed in this verification.

## Seeding method and safeguards

- Script: `scripts/seed-six-demo-accounts.mjs` (committed).
- All registration and login traffic went through the ordinary `/api/auth/register` and `/api/auth/login` routes.
- The normal per-IP registration rate limit was encountered after five accounts. **No bypass, header spoofing, server restart, limiter change or alternate origin was used.** The script was rerun after the normal window, and the sixth account registered normally.
- Shared synthetic passphrase was read from `PSC_DEMO_PASSWORD`; it was not printed, committed or placed in browser code. Credentials remain outside the repository.
- The script creates one isolated case and three synthetic PDFs per account and verifies the document count after seeding.
- Reset behavior deletes only the primary account's synthetic cases through the normal confirmed reset route; it does not weaken authentication or delete other accounts.
- All content is explicitly fictional. No real records, provider calls, live sessions or paid resources were used.

## Limitations

- This is builder verification, not an independent acceptance gate.
- The six accounts use the same synthetic passphrase stored outside the repository; that is acceptable only for the local classroom demonstration. It must never be reused for a real service.
- The dashboard's `/dashboard` preview remains a UI-only synthetic preview; the live API path is separate.
- The sixth-account success was observed after the normal rate-limit window; the completed rerun transcript is retained in session evidence and the script remains repeatable.
- No claim is made about production account provisioning, real-user onboarding or identity verification.

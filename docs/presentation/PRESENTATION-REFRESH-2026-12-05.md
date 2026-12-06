# Presentation and demo refresh — integrated candidate — 2026-12-05

This is a dated refresh for the integrated candidate on `integration/e1-s3-ui-2026-12-05` (merge `dd44dbc` of
verified backend `0e074c4` and verified UI `2f30553`, plus frontend compatibility fix `b61f5c8`). It adds to
earlier presentation documents and does not replace them. `PRESENTATION-CORRECTIONS-2026-12-05.md` still applies;
where this refresh is newer about deletion, this refresh takes precedence.

**Synthetic only.** Every account, case and PDF in the demonstration is fictional. Do not open, upload, paste or
dictate real or untrusted documents, names, case numbers or identifiers. This is legal information, not legal
advice, and nothing is filed or sent.

## Verification state of this candidate (say no more than this)

- Builder-side on this integrated tree: typecheck and build pass, and the backend account suite passes
  52/52, all as reported by the integration owner. Focused frontend file `AccountDeletion.test.tsx` passes
  20/20 after `b61f5c8`.
- The full unit suite, Playwright browser checks and independent review of the **integrated** candidate are
  **pending** (Codex verifies, Claude reviews). Until they are recorded, do not quote combined test totals for this
  candidate. Quote only the earlier per-commit numbers already listed in the corrections document, labelled with
  their commits.
- Owner acceptance of the integrated candidate is pending.

## What changed since the 2026-12-04 runbook

1. **Account deletion request now exists (OD-61, immediate only).** A signed-in fictional account can request its
   own deletion from **Account**. There is no recovery, undo or cancellation path; the recovery endpoint was removed.
2. **The result screen is truthful about status.** After the server accepts a request it shows *"Status:
   requested, not yet completed"*, that complete deletion is promised within **seven calendar days at most** (a
   maximum, not a verified result), and that **backup retention limits have not been verified**. The timestamp row
   is labelled *"Purge target reported by the service (not a completion confirmation)"*. Before `b61f5c8` it was
   wrongly labelled as the seven-day maximum.
3. **Myra is present sitewide.** Pages outside the dashboard have an **Ask Myra** dock with a local text guide and
   the optional consent-gated live panel. The dashboard uses its own assistant dock, so only one Myra control
   appears at a time.
4. **Page awareness.** Each page has a local page-guidance panel that explains the current page in plain language.
   Browser read-aloud of that text is labelled as the local browser voice, **never Myra**.
5. **Navigation continuity and voice commands.** The voice-control bridge accepts allowlisted navigation and local
   accessibility commands: open a named page, go back, read or explain this page, scroll, highlight controls and
   switch between guided and independent modes. Voice cannot submit forms, press deletion or submission controls,
   or enter passwords; such requests get a safe explanation instead.

## Integrated demo path (fits the existing 5–6 minute script)

The timings follow `FIVE-MINUTE-PRESENTATION-SCRIPT-2026-12-04.md`. Only the demo beats inside existing segments
change; the overall length does not.

| Script segment | Integrated demo beat | Approx. on-screen time |
| --- | --- | --- |
| 1:05–1:50 Front door and Myra | Landing page and the prerecorded Myra introduction. Open **Ask Myra** and show the local text guide. *Optional:* the single live Myra session (see the next section), or the fallback. | 30–40 s |
| 1:50–2:30 Guidance and accessibility | Page guidance on the current page; browser read-aloud with the visible "not Myra" label. One voice/dictation navigation command, e.g. "open action plan", landing on the named page. Show the guided/independent choice. | 30–35 s |
| 2:30–3:20 Document intelligence | Unchanged: synthetic PDF review, uncertainty, correction/confirmation, guided manual entry. | unchanged |
| 3:20–4:05 Legal/employment/action plan | Unchanged. | unchanged |
| 4:05–4:45 Privacy, security, honest limits | **Accessible deletion request** on a disposable fictional account: open the dialog, consequences listed, type the password privately, type DELETE, tick the box, confirm. Show the result screen: *requested, not yet completed*; seven calendar days **as a maximum**; backup retention **unverified**. Mention that Myra and voice cannot delete. | 25–30 s |
| 4:45–6:00 | Unchanged (stack, evidence, not verified, close). | unchanged |

Script line for the deletion beat (≈20 s):

> "Deletion is the user's own action: password, typing DELETE and an acknowledgement. Myra and voice commands
> can't do it. The screen says what is true: the request was accepted and access ended, but deletion is not
> reported complete. Seven days is our maximum, not a verified result, and backup retention hasn't been verified."

### Deletion beat: preparation

- Use a **separate disposable fictional account** (email ending `@example.test`, password of 15+ characters), not
  one of the six seeded accounts. Deleting a seeded account would break the six-account seed verification.
- Register it before class. Registration is rate-limited (5 per hour per IP), so do not create it live.
- The password is typed privately and never spoken aloud, projected or dictated. Hide the keyboard area if the
  screen is mirrored.
- A deleted account cannot be restored. To rehearse again, register a new disposable account.

## Live Myra segment: bounded

- **At most ONE live session**, explicitly authorized by the owner for that presentation, and **at most three
  minutes**. The panel enforces a 2:30 hard cap. Plan to use about 30–40 s on stage and press **End** yourself;
  do not restart or open a second session.
- **Precondition:** the owner confirms on the provider dashboard, before class, that the remaining **free-tier**
  allowance covers the session. This refresh does not verify that allowance. If it is not confirmed, use the
  fallback and do not start the live panel.
- Consent is ticked on screen by the presenter. The microphone starts only after **Start**.
- Do not claim that the live session completes actions, navigates or deletes anything.
- Ending the session or unticking consent stops new audio. It does not erase what the provider already received.

### Fallback (use if any precondition fails, the network is down, or the session does not start within its timeout)

1. Play the locally served prerecorded Myra introduction (captions and transcript).
2. Continue with the local text guide, page guidance and the labelled browser read-aloud.
3. Say plainly: "The live avatar isn't running right now; this is the local guide." Do not substitute a stock
   avatar, stock voice or another persona.

## Claims: allowed and forbidden for this candidate

| Do not say | Say instead |
| --- | --- |
| "The account is deleted" / "erased" / "wiped" | "Deletion was requested and access ended; deletion is not reported complete" |
| "Deleted within seven days" / "seven-day deletion is verified" | "Seven calendar days is the stated maximum; it has not been verified" |
| "Backups are deleted" / any backup date | "Backup retention limits have not been verified" |
| "GDPR/CCPA compliant", "compliant deletion", any compliance claim | Nothing; no compliance claim is made |
| "Physically erased" / "removed from the provider" / third-party erasure | Nothing; no physical or third-party erasure is claimed |
| "Myra deleted it" / "you can delete by voice" | "Only the account owner can delete, through the dialog; Myra and voice can't" |
| "Myra read that aloud" (for browser read-aloud) | "That's the browser's local voice, labelled as not Myra" |
| "Integrated candidate fully verified" | "Integrated verification is pending; per-commit evidence is recorded" |

## Unchanged limits (still state them)

Live voice-guided action journey not verified; hands-free acceptance not verified; screen-reader and
cross-browser audits outstanding; no WCAG 2.2 AA certification claim; owner acceptance pending; production
readiness (EXP-05 key custody, encrypted backups and no-resurrection, publication-history remediation, provider
authorization, full independent security verification) remains separate, undated and OPEN.

## Evidence links

- Deletion limits: `docs/evidence/BACKUP-RETENTION-AND-DELETION-LIMITS-2026-12-05.md`
- UI verification (pre-integration): `docs/evidence/CODEX-VERIFY-UI-2f30553-2026-12-05.md`
- Backend verification (pre-integration): `docs/evidence/CODEX-VERIFY-BACKEND-3464650-2026-12-05.md`
- Story: `docs/stories/E1-S3-seven-day-deletion.md`; owner decisions: `docs/planning/OWNER-DECISION-REGISTER.md`
- Runbook addendum: `docs/presentation/DEMO-DAY-RUNBOOK-2026-12-04.md` § "Addendum — 2026-12-05"

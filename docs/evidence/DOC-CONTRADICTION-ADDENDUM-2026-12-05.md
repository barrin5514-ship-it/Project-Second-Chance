# Documentation contradiction addendum â€” 2026-12-05

Dated correction for statements that no longer match the code or the owner decisions. Historical evidence is
append-only, so the originals are left in place; this file is the authoritative reconciliation.

## 1. Read-aloud attribution

`VOICE-CONTROL-INVENTORY-2026-12-04.md` Â§1 and `MASTER-DEMO-DECK-NOTES` line 10 describe guided-step,
manual-entry-question and action-plan read-aloud as implemented.

**Current truth:** commits `243c57e` and `ff6d163` removed them. Browser read-aloud now exists only in
`PageGuidance`, `VoiceControl`, `DocumentReview`, `AccountPage` and `LegalSupportCenter`, and every control is
labelled as a local browser voice, never as Myra. Myra is the only assistant voice.

## 2. Deletion and recovery period

Owner decision OD-61 approves seven-day deletion with no recovery or undo. `OD-33` in the register still
describes a 30-day recovery window, and `apps/server/src/account/accountRoutes.ts` implements
`account/recovery`.

**Current truth:** the seven-day decision supersedes OD-33. The code still implements the superseded recovery
model, so seven-day deletion is **not implemented** and must not be described as implemented or compliant.
EXP-05 remains open.

## 3. Claude review status

The five-minute presentation script says Claude reviews are "process-blocked and not claimed as PASS". The
voice-control inventory and owner-actions record Claude PASS at `19bcc53`.

**Current truth:** both are historical statements about different moments. Claude reviews did PASS at
`19bcc53` and on the later voice-back containment change. Claude has also since reviewed the voice-attribution
work as a reviewer, and its findings drove three corrective commits. Do not describe Claude review as
process-blocked.

## 4. Provider and avatar naming in the acceptance packet

`CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md` Â§4 states Nuance is not part of the classroom MVP, and its
2026-12-04 addenda use the name "Mina".

**Current truth:** the live persona provider is Anam, in saved-persona mode. The approved avatar is **Mia** and
the voice is **Dana**; see `AVATAR-NAMING-CORRECTION-2026-12-05.md`.

## 5. Superseded avatar and provider blocking statements

The 2026-12-03 presentation script line 96 says the Anam avatar and voice remain BLOCKED, and its slide 9 says
the avatar is a stock fallback.

**Current truth:** owner decision OD-63 configures the saved persona `e2e06a71-3bef-40c6-abe3-629c212c01e8`,
and the server sends only that `personaId`. Stock fallback is no longer the intended path. The owner's live
confirmation of the Lab-side avatar, voice, prompt and expressivity is still pending, and that remains the only
open part of this item.

## 6. Synthetic demo environment summary

`SYNTHETIC-DEMO-ENVIRONMENT-2026-12-04.md` opens with a "what exists" section describing a single account and
unseeded cases, while a later addendum records six accounts, six cases and eighteen PDFs.

**Current truth:** the later addendum governs. Extraction states, notifications, tasks and progress exist only
in the frontend gallery, not as backend records, and there is no reset control in the UI. Do not describe the
demo data as fully backed by server-side records.

## 7. Which commits are being presented

Demo Day material must name the exact commits under demonstration, because the documentation lives in the
persistence worktree while the current voice UI lives on an unmerged frontend branch.

**Current truth:** UI candidate `a842031` (independently VERIFIED by Codex); backend candidate `67fc65d`
(guard independently PASS; its regression run returned CHANGES_REQUIRED only because a fixture-heavy test timed out under concurrent load, and the same commit was green 1,229/1,229 uncontended). Nothing is merged, so any deck must say the
demonstration runs from feature branches.

## Standing rule

Before Demo Day, every claim in the deck and video must be traceable to a verified commit or an owner decision
recorded in this repository. If it is not, soften it or remove it.

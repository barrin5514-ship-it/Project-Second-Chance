# Avatar naming correction â€” 2026-12-05

**Owner decision (2026-12-05):** the approved assistant is **Myra**, the approved avatar is **Mia**
(avatar ID `e9d42cb2-cfb1-479e-ada5-2b45150d024e`), and the approved voice is **Dana**.

No persona configuration was changed by this correction. Only documentation wording changed.

## What was wrong

Several December 2026 notes referred to the owner-facing avatar as **Mina**. That was a misnaming.
`MYRA-AVATAR-ROOT-CAUSE-2026-12-04.md` additionally recorded
a *different* avatar ID, `65bdc796-f739-47fe-9a48-1134dc3ddae4`, under the name "Mina"; that ID is not
the approved avatar and must not be used to identify it.

## What changed

Forward-looking documents were corrected to **Mia**:

- `docs/evidence/OWNER-APPROVED-VISUAL-DIRECTION-2026-12-04.md`
- `docs/planning/FUTURE-ENHANCEMENT-BACKLOG.md`
- `docs/presentation/CLASSROOM-MVP-5MIN-PRESENTATION-AND-VIDEO-SCRIPT-2026-12-03.md`

## What did not change

Historical evidence under `docs/evidence/` and the dated acceptance/walkthrough records are
**append-only** per `docs/process/EVIDENCE_INTEGRITY.md`. Their wording is left as written on the day,
because it records what was observed and what the owner said at that time. Where those files say
"Mina", read it as the approved avatar **Mia**; this record is the authoritative amendment.

The following files still contain historical "Mina" wording by design:

- `docs/evidence/MYRA-AVATAR-ROOT-CAUSE-2026-12-04.md`
- `docs/evidence/MYRA-FINAL-PERSONA-2026-12-04.md`
- `docs/evidence/MYRA-LIVE-ANAM-2026-12-04.md`
- `docs/evidence/MYRA-PROVIDER-DISCLOSURES-2026-12-04.md`
- `docs/planning/CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md`
- `docs/planning/CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`

## Standing rule

Use **Myra** for the assistant, **Mia** for the avatar and **Dana** for the voice in all new material,
including the presentation, the demo video and the acceptance packet. Do not describe the avatar as
Mina, and do not present the `65bdc796â€¦` ID as the approved avatar.

## Amendment to this record — 2026-12-05 (after independent review)

Independent verification found three defects in the first version of this record. They are corrected here
rather than silently rewritten.

1. The old avatar ID `65bdc796-f739-47fe-9a48-1134dc3ddae4` was attributed to both `MYRA-FINAL-PERSONA`
   and `MYRA-AVATAR-ROOT-CAUSE`. It appears only in `MYRA-AVATAR-ROOT-CAUSE`; `MYRA-FINAL-PERSONA`
   already records the approved `e9d42cb2-cfb1-479e-ada5-2b45150d024e`.
2. The "what changed" list named `docs/planning/OWNER-APPROVED-VISUAL-DIRECTION-2026-12-04.md`. The file
   is at `docs/evidence/OWNER-APPROVED-VISUAL-DIRECTION-2026-12-04.md`.
3. The append-only claim was too broad. That file lives under `docs/evidence/` but is a standing
   forward-looking direction, so it is edited in place. Dated observation and acceptance records that
   record what was measured, seen or decided on a given day remain append-only; the six historical files
   listed above are byte-for-byte unchanged.

A later commit also removed absolute user paths from the coordination record and normalised garbled
punctuation introduced when the three forward-looking documents were edited.
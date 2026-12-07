# Myra expression review - 2026-12-07

Role: BMAD UX Designer (Sally). Status: design proposal only. No option is approved.

## Finding

An independent outside user test (2026-12-07) reported that Myra does not smile with her eyes, looks too serious, and would be more approachable with a warmer, natural smile. This is one report. The review below is design judgment, not user evidence.

## Recommendation

1. Trial **Alternative B (soft greeting smile)** as the standby portrait, after the user check at the end. It is the clearest improvement and is almost entirely her own unaltered expression.
2. If the closed-mouth, composed look should stay, use **A**. The difference is small and hard to see at app sizes.
3. Treat the standby portrait and the live avatar as separate problems. Changing the PNG does nothing to the live face.

**Limit of this method:** none of the footage I reviewed contains a clear smile that visibly reaches the eyes (cheeks lifted, lower lids raised, creasing at the outer corners). These alternatives are warmer, not broadly smiling. Pushing the edit further started to read as smug or narrow-eyed. If testers still say "not warm enough", this method will not close the gap.

## What reads as serious in the current portrait

- **Eyes:** wide open, upper lids high, lower lids flat. The mouth was lifted but the eyes did not take part, so it reads as watchful.
- **Brows:** high, sharp, dark arches. With the fixed gaze this reads as assessing.
- **Mouth:** closed and nearly level, with only a small corner lift. Reads as polite or reserved.
- **Cheeks:** no lift and no change under the eyes.
- **Posture:** head upright, face square to camera, shoulders level. Close to an ID photograph.
- **Tone:** shaded side of the face, muted grade, black top. Adds soberness; left unchanged.

## The alternatives

All are 1152 x 768 with the same camera framing and the Anam watermark. All come from `apps/web/public/myra-intro.mp4` (25 fps), upscaled 2x with Lanczos. No image generation or external image service. Edits are small smooth local pixel displacements; values are peak settings in output pixels. Head position differs slightly between frames. See `comparison-sheet.png`.

| File | Source | Changes | Assessment |
|---|---|---|---|
| `alt-a-same-moment-smile-to-eyes.png` | Frame 239 (9.56 s), the current portrait's source, edited afresh | Lower lids up 3.9, cheeks up 4.5, mouth corners up 5.1 and out 2.3, upper lids down 1.2, brow arches down 1.8 | Same pose and gaze, slightly softer eyes. Still composed; smallest change. |
| `alt-b-soft-greeting-smile.png` | Frame 161 (6.44 s), just after her name in the greeting | Mouth 1.2, lids 1.0, cheeks 1.2 | Lips parted with a hint of teeth, brows lower and more level, softer eyes. Warmest. Risk: may read as about to speak; teeth are soft because the source is 576 x 384. |
| `alt-c-attentive-open-smile.png` | Frame 748 (29.92 s) | Mouth 1.6, lids 1.6, cheeks 1.8 | Direct, attentive eye contact with a slight open smile. Livelier, but the mouth is a little uneven and looks more mid-sentence than B. |

**Discarded:** a closed-mouth smile from frame 1023 (40.92 s). Raised chin and heavy upper lids read as cool or appraising.

I looked at each delivered image and saw no warping or seams at full size or close up. That is one reviewer's inspection, not a test.

**Small sizes:** at the 56 px companion button her face is only a few pixels wide and the options do not meaningfully differ. A tighter face crop at small sizes would probably help more than an expression edit. That is a separate CSS change, not made here.

**Not checked:** Anam's terms on editing and displaying stills of its avatar. Confirm before shipping an edited frame (the current portrait is already one).

## Body language

A still can only use posture that exists in the footage. She stays front-on and symmetrical, with no visible hands, lean or head tilt that I would use. I did not alter head angle or shoulders. In the live avatar, movement can be influenced but not choreographed.

## Expression guidance, including serious topics

Warmth means attention, not constant smiling. A smile beside bad or uncertain news can read as dismissive, or as a hint that things will be fine, which conflicts with the No False Hope rule.

| Moment | Face | Eyes and brows | Documented cue to consider |
|---|---|---|---|
| Greeting, goodbye | Gentle smile | Soft, direct | `[warm]` |
| Listening | Closed relaxed mouth, small nods | Steady, brows relaxed | idle prompt |
| Explaining steps | Neutral-pleasant | Direct | none, or `[warm]` sparingly |
| "Can you tell me whether I will win?" or any limit on what Myra can say | No smile | Relaxed, sincere | `[supportive]` |
| Deadlines, consequences, records | No smile, calm and level | Steady, no raised-brow alarm | none |
| Disclosure of distress, shame or loss | No smile, slower pace | Soft, brows slightly drawn is acceptable | `[supportive]` or `[concerned]` |

Do not use `happy`, `playful`, `laughter`, `surprised`, `sad`, `angry` or `distressed` in this product.

## The live avatar

### What I could observe

The live-run screenshots (`live-mid.png`, `live-end.png`) show the panel scrolled past the video, so **they do not show her face**. I could not assess the live expression from them. The intro footage carries the Anam mark; in it, the non-speaking opening is flat and closed-mouthed, and soft smiles appear while she speaks. I have not verified that the footage and the live session use the same avatar model and settings.

### Documented by Anam (pages read 2026-12-07)

- **Director Notes** are set as `directorNotes` in `personaConfig` on the session-token request: `presetStyle` (includes `warm`, `supportive`) or `customStylePrompt`; `customIdlingStylePrompt` for listening and pauses; `expressivity` 0 to 1. `presetStyle` cannot be combined with either custom prompt. [Director Notes](https://anam.ai/docs/personas/director-notes), [Create session token](https://anam.ai/docs/api-reference/sessions/create-session-token.md)
- They guide style only, with **no deterministic gesture, gaze or pose control**. High expressivity can look exaggerated or unstable. Custom prompts may be followed less consistently than presets. [Director Notes](https://anam.ai/docs/personas/director-notes)
- **Inline cues** such as `[warm]`, `[supportive]`, `[concerned]` shift one turn. The persona's LLM can be instructed to emit them, or the Lab **Dynamic** toggle adds that instruction (on by default for new personas; existing ones keep their saved state). Support is best effort and works best with expressive voices (Cartesia Sonic 3.6, ElevenLabs v3/v4). [Director Notes](https://anam.ai/docs/personas/director-notes)
- Director Notes need a Cara 4 avatar; `cara-4.1-express` is recommended and listed on all plans. The avatar must support the requested model. [Models](https://anam.ai/docs/introduction/models.md), [Changelog](https://anam.ai/docs/changelog.md)
- **Saved personas:** the session-token reference lists only `personaId` and `voiceGenerationOptions` for that variant, and the update-persona reference has no `directorNotes` field. [Create session token](https://anam.ai/docs/api-reference/sessions/create-session-token.md), [Update persona](https://anam.ai/docs/api-reference/personas/update-persona.md)
- Anam advises a **neutral** avatar source image, mouth closed but not tense. [Best practices](https://anam.ai/docs/personas/avatars/custom-avatar-best-practices.md), [Director Notes](https://anam.ai/docs/personas/director-notes)

### What this project sends (read from code)

`apps/server/src/anam/anamGateway.ts` sends only `personaId` in saved-persona mode. The ephemeral fallback sends avatar, model (default `cara-4.1-express`), voice, LLM and system prompt, with **no `directorNotes`**. The system prompt asks for a warm manner but has no cue instruction, and is not sent in saved-persona mode. I read no `.env`, so I do not know which mode or model the live demo uses.

### Inference (not verified)

- In saved-persona mode the levers appear to be the Dynamic toggle, a cue instruction in the persona's system prompt, an expressive voice, the avatar model, or a different avatar. Whether Lab offers more than documented is unknown; I did not open it.
- An idle style probably matters most, since the listening face is what looks serious. That needs ephemeral mode: an application and configuration change needing its own story, TDD, review and owner approval, and it moves persona settings out of the saved persona.
- Asking for a smile in ordinary system-prompt prose is unlikely to move the face. Avoid stage directions such as "*smiles*", which may be spoken aloud.
- Making a smiling custom avatar is not advised: Anam asks for neutral sources, and it would be a new avatar.

### Starting values for a later approved trial (untested)

```json
"directorNotes": {
  "customStylePrompt": "Warm, calm and attentive. Gentle natural smile when greeting and encouraging. Relaxed brows, friendly steady eye contact. Sincere and unsmiling for serious matters.",
  "customIdlingStylePrompt": "Listening closely with relaxed brows, soft eyes, a faint closed-mouth smile and occasional small nods.",
  "expressivity": 0.4
}
```

Judge it on a greeting, the "will I win" question and a distressing disclosure. She must not smile through the last two.

## Questions for the next outside-user test

Setup: label the four stills W, X, Y, Z without saying which is current. Rotate the order between people. Show them at app size first, larger second. Use fictional scenarios only. Do not mention smiles or seriousness before question 3.

1. Look at this person for a few seconds. In your own words, how does she seem?
2. You have just received a worrying letter about a background check. Which one would you most want to talk to? Why?
3. For each, from 1 to 7: how approachable, how trustworthy, how sincere?
4. Does any smile look forced, smug or out of place for this subject?
5. Does anything about any face look edited, blurry or unnatural?
6. Do these all look like the same person?
7. Which would you not want to see beside difficult news? Why?

For a later live trial, if approved: did her face change while listening, did it suit what she was saying, and did any moment feel wrong?

Suggested bar before replacing the portrait: the alternative is rated more approachable than current, is no lower on trust or sincerity, and nobody calls it fake. With a handful of testers, treat this as direction rather than proof.

## Process record

- Read `.agents/skills/bmad-agent-ux-designer/SKILL.md`.
- `uv run --no-cache _bmad/scripts/resolve_customization.py --skill .agents/skills/bmad-agent-ux-designer --project-root . --key agent`: exit 0 (absolute paths passed).
- `uv run --no-cache _bmad/scripts/resolve_config.py --project-root .`: exit 0 (absolute path passed).
- The skill has no render step, so `render_skill.py` was not run. Greeting and menu skipped as non-interactive; `bmad-ux` not invoked.
- Images made with installed ffmpeg, Python, Pillow and NumPy. No test suites, Anam API calls or sessions, installs, commits or pushes.

## Coordinator note (Claude, 2026-12-07)

Earlier on 2026-12-06 the owner asked for "a gentle smile no teeth showing". Alternative B shows a hint of
teeth and alternative C an open smile, so both conflict with that stated preference. Alternative A is the only
closed-mouth option. The owner decides; the portrait in the application is unchanged.

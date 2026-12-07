# Myra's Anam persona: original configuration (restore point)

Recorded 2026-12-07 from Anam Lab (read only), before any change. Identifiers of the persona itself are not
repeated here. The app's API key may only mint session tokens, so persona changes are made in Anam Lab.

**Restore point:** Anam published **version 10**, published 2026-12-05T17:06:16Z.

| Setting | Original value |
| --- | --- |
| Name in Lab | Mia |
| Avatar | Mia (active version cara-4-8), model cara-4.1-express |
| Voice | Dana (sonic-3.6), speed 0 |
| Language model | Qwen 3.8 27b (id 65421f1c-c7de-4bc4-ac27-d171c16ef41f) |
| Language code | inherit (transcription: English, Cartesia Ink-2) |
| Skip greeting | **false** |
| Uninterruptible greeting | false |
| Voice detection options | `{}` published, `null` draft |
| Director notes | none |
| Maximum session length | not set |
| Zero data retention | false |
| Apply default prompt / emotion cues | true / true |
| System prompt | 8851 characters, identical published and draft (unchanged by this work) |
| System tools | change_language, end_call, skip_turn, pause_conversation |
| Client tools | navigate_to_section, propose_draft_response, propose_review_correction (await result, 5 s) |

Original opening message:

> Hello, I'm Myra, your AI guidance assistant with Project Second Chance. Navigating the legal system can feel
> overwhelming. I'm here to help you understand the information in front of you, explore your options, and identify
> your next steps. How can I support you today?

## Planned change (NOT yet made)

| Setting | New value | Why |
| --- | --- | --- |
| Skip greeting | true | The app speaks the greeting in the selected language. |
| Voice detection options, speech languages | `["en","es"]` | So spoken Spanish can be transcribed. |

Avatar, voice, language model, system prompt and tools stay as they are. The change is published only together with
the app code that speaks the greeting; either one alone would give a double or a missing greeting.

**To reverse:** set Skip greeting back to false and remove the speech languages, then publish; or restore version 10.

## Why the app handles drafting requests itself

The three client tools were already attached, yet earlier live calls showed no tool events: the model did not call
them. The app now recognises an explicit drafting request, typed or spoken, and uses the existing confirm step.

## Addendum: change published (2026-12-07)

Published in Anam Lab under the owner's 2026-12-07 authorization, after the app code that speaks the greeting was
integrated (`9bf183d`). In Lab: "Wait for the user to speak first" on (Skip greeting true) and speech-to-text
languages English, Spanish (`{"sttLanguages":["en","es"]}`). Before publishing, the draft showed the same avatar,
voice, voice speed, language model, tool list and system prompt length (8851) as the record above. Lab showed
"Published" afterwards. The list of Lab versions also advances on draft saves, so reverse by the two settings
above (or restore version 10, published 2026-12-05T17:06:16Z).

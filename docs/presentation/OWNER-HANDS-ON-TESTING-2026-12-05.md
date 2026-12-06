# Owner hands-on testing guide — integrated candidate (2026-12-05)

Synthetic-only. Do not enter real names, case numbers, documents or credentials. Nothing is filed, sent or published.

## 1. Start the application

From the integration worktree (`%PUBLIC%\PSC-Integration-2026-12-05\ProjectSecondChance`, where `%PUBLIC%` is the
Windows public profile root):

```
npm run dev
```

This starts the API on `http://127.0.0.1:3001` and the web app on **http://127.0.0.1:5173** (same-origin proxy, no
CORS). Open that URL in Chrome or Edge. No `.env` is required: the app runs synthetic-only, and the live avatar
reports an honest unavailable fallback because no provider key is configured in the repository.

## 2. Synthetic demo accounts

Option A — register your own: on `/account`, choose Create account, use an email ending `@example.test` and a
password of 15+ characters.

Option B — seed the six approved demo accounts (run once, after the registration rate-limit window has reset):

```
$env:PSC_DEMO_PASSWORD='<a synthetic password of 15+ characters>'
node scripts/seed-six-demo-accounts.mjs
```

The seeded accounts are `classroom.demo@example.test`, `marcus.demo@example.test`, `taylor.demo@example.test`, and
three more printed by the script; each has one clearly fictional case and three synthetic PDFs. Use the password you
set. Do not use a real password.

## 3. Suggested walkthrough (about 10 minutes)

1. **Landing** — approved navy/gold landing, concise capabilities, Myra introduction, privacy/legal links in the
   footer. Switch **English / Español** in the header; the choice persists across pages and reloads.
2. **Account** — register or sign in; notice the accessible onboarding choice (guided or independent) and that the
   password is never sent to Myra.
3. **Myra companion** — on any page, use the persistent companion: minimise, expand, change size (small/medium/large;
   it persists), read the page guidance, use captions and keyboard controls. Confirm it stays mounted and does not
   restart while you move between pages. With Spanish selected the companion shows that the live avatar voice is
   English.
4. **Dashboard** — guided steps, page awareness, Myra's plain-language explanations and the language selector.
5. **Cases and documents** — open a fictional case, upload one of the synthetic PDFs, review the extraction, and make
   a correction through the review flow.
6. **Action plan** — adjust a step and confirm it saves; resources can be saved to the plan.
7. **Legal and official sources** — search the synthetic demonstration corpus (clearly labelled synthetic), then use
   **Find official sources / Buscar fuentes oficiales** for curated official court, agency and legal-aid pages with
   clickable citations and language-aware summaries.
8. **Privacy and consent** — confirm consent is off by default, no provider call happens without consent, and the
   disclosures state that Myra is not a lawyer and privilege is not created.
9. **Deletion** — on a disposable fictional account, open Delete this account, review the consequences, type DELETE,
   enter the password and confirm. The screen must say "requested, not yet completed", seven days as a maximum, and
   that backup retention is unverified. Deleted accounts cannot be restored.

## 4. Known limitations (please do not treat these as working)

- **Live Myra video/voice is not available in this build.** No `ANAM_API_KEY` is configured in the repository; the
  companion shows its truthful fallback. The saved persona, Mia avatar and Dana voice are verified only at the
  provider configuration level. The single authorized live session has not been started.
- **Spanish is partial.** Navigation, landing instructions, page guidance, companion labels, the legal disclaimer and
  deletion essentials are translated. The recorded intro video and captions, live captions and the live voice, the
  legal search form labels, and several account/cases/Myra page bodies remain English. The Spanish copy is
  author-written and has not had a human review.
- **Legal grounding:** the synthetic corpus is a demonstration and is labelled as such; the official-source panel
  returns curated summaries of real official pages with clickable links. Source reachability and legal accuracy on
  the live web have not been independently certified, and neither path is legal advice.
- **Voice interaction requires a microphone and the live session**; without them, use typing, captions and the manual
  controls.
- Resource cards carry verified names, descriptions and limitations, but not every telephone number, eligibility rule
  or application instruction.
- No full screen-reader or cross-browser audit; no WCAG 2.2 AA certification is claimed.

## 5. Owner acceptance checklist

- [ ] Landing and visual direction match the approved reference; disclosure readable and legal page reachable.
- [ ] Registration, sign-in and accessible onboarding work; no password ever reaches Myra.
- [ ] English/Spanish selection works, persists, and the page language attribute updates.
- [ ] Myra companion is persistently present, adjustable, minimisable and does not obstruct primary controls on
      desktop and phone.
- [ ] Page awareness, captions, keyboard controls and plain-language explanations are usable.
- [ ] Document upload, extraction, review and correction complete a full journey.
- [ ] Action plan edits save; resources can be saved to the plan.
- [ ] Synthetic legal results stay labelled synthetic; official-source cards show authoritative pages with working
      citations and language-aware summaries; nothing fabricated.
- [ ] Privacy and consent behave as described; no provider call without consent.
- [ ] Account deletion is accessible, truthful and irreversible, with the disclosed limits.
- [ ] Known limitations above are acceptable for the classroom demonstration.

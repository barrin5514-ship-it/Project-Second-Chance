# Package B: legal topic referrals (2026-12-08)

Owner approved on 2026-12-07. Builder record; independent verification pending.

## What was built

Referrals for the eight requested topics (child support; custody and visitation; juvenile; domestic violence and
protective orders; guardianship; divorce and separation; debt and wage garnishment; disability rights), for four
gaps (eviction and housing; served with court papers; warrants, probation and license problems; immigration) and a
catch-all.

- **In conversation** (text guide and live Myra): when someone asks about a topic in English or Spanish, cards show
  the official pages, what each does and does not do, and legal aid directories. A short note says what the app cannot
  do ("I can't explain this yet", "I cannot work out your deadline").
- **Legal support page**: "Help by topic" lists every topic, so no one has to phrase a question the right way.
- **Saving**: topic pages can be saved to the account like other resources.

Backend (`topicDirectory.ts` and one line of `savedResourcesRoutes.ts`) was written by DeepSeek from tests written
first by Claude. Authentication, origin, CSRF and size checks are unchanged.

## Sources

21 pages, each opened on 2026-12-08 and read before its description was written. The U.S. Department of Labor site
refused the automated fetch and was read in a browser. Descriptions state only what the page showed.

## Test record (failed first, then passed)

- `myra/myraResourceRequest.test.ts`: 36 failed, 30 passed, then 66 passed.
- `legal/topicReferrals.test.ts`: 3 failed (3 passed against the empty stub), then 6 passed.
- `legal/MyraResources.test.tsx` and `dashboard/LegalSupportCenter.topics.test.tsx`: 6 failed, then passed.
- `server/legal/topicDirectory.test.ts` and the new save test: 2 failed, then passed.

Builder run on 2026-12-08: server legal and resources, web legal, myra and dashboard: 95 files, 1205 passed (this run
also included the two package C notes test files).

## Limits

- No lawyer has reviewed the wording. No human has reviewed the Spanish.
- Recognition works on phrasing and will miss some questions; the topic list is the fallback.
- **Georgia juvenile matters:** no suitable public page was found. The Georgia entry is the public defender finder,
  whose page was not seen to mention juvenile cases.
- Most pages are in English; Spanish cards say so.
- Pages change. Recheck every link before the presentation.
- What live Myra says in a call is not verified; she is told to show these cards and give no legal advice.

## Addendum, 2026-12-08: independent review of `a54bcdb` and correction

**Codex: CHANGES REQUIRED, B-01 (medium).** Police or immigration custody could bring up child custody pages, in
Spanish where English did not. Saving safeguards unchanged. It could not open lawhelp.org, and checked
uscis.gov/avoid-scams only through indexed official text.

Corrected: "custody" held by police or immigration is no longer read as custody of a child, in either language; family
custody requests, including state custody of one's children, still are. 9 recognition checks and 1 text-guide check
failed first (one of them against the builder's first version, which also dropped the word "immigration"), then passed.
Recognition is by phrasing and will miss some wording.

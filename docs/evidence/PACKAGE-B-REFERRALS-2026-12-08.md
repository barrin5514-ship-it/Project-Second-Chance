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

## Addendum, 2026-12-08: second round and second correction

Codex, second round, on a clean copy of `409fb9a`: typecheck and publication check passed; safety tests 145 passed; 210 files, 2773 tests passed. No browser tests. Claude's review did not run, because Codex did not pass the batch.

**Package B: CHANGES REQUIRED.** B-01 was only partly fixed ("the police have custody of me", "la policia me tiene en
su custodia" and "bajo custodia de las autoridades de inmigracion" still gave child custody pages). **B-02 (medium):**
the first correction broke "My children are under the custody of the state" and "Mis hijos estan bajo custodia
estatal". The builder's test set was too narrow to show either.

Second correction (the last allowed): when an authority is named and nothing in the sentence is about family, "custody"
is read as being held; "in custody of the state" is left as a family matter. 9 checks failed first, then 105
recognition checks passed. Against the version before the first correction, over 84 generated family sentences none
that gave custody pages stopped doing so, and none of 39 generated police or immigration sentences give them. It is
still phrase recognition: some wording will be missed, for example "the police have my son in their custody".

## Addendum, 2026-12-08: third round, package B not accepted

Codex on a clean copy of `8905f22`: typecheck and publication check passed; safety tests 145 passed; 210 files, 2797
tests passed. **Package B: CHANGES REQUIRED.** Claude's review did not run. Confirmed by the builder:

- B-01: a child held by police or immigration still brings up child custody pages ("The police have custody of my
  son", "La policia tiene la custodia de mi hijo").
- B-02: a family request that mentions the other parent in jail or in the police now gets nothing ("I need help with
  custody because my ex is in jail", "Mi ex es policia"). The builder's rule caused this.

Both allowed corrections are used, so nothing more was changed. Package B is not accepted. Phrase rules have failed
three times; the owner decides: stop guessing and label the custody pages (recommended), another rule correction, or
accept the two gaps as recorded limits.

## Addendum, 2026-12-08: owner's decision, custody pages are labelled (`7d6618c`)

The owner chose to stop guessing ("Yes, do that"). All custody rules added by the two corrections are removed. Any
custody wording shows the custody pages, and their note now begins: "These pages are about custody of children. If
someone is being held by police or immigration, ask a lawyer or legal aid." (Spanish equivalent.) The note appears
both in Myra's links and in the Legal Support Center.

- B-02 is closed: the rules that caused it are gone.
- B-01 is not excluded any more; it is labelled. A sentence about someone held by police or immigration still brings up
  custody pages, and does not bring up the criminal or immigration pages instead.
- One expectation changed with the design: "I was taken into custody last year" was expected to give nothing; it now
  gives the labelled custody pages.

Test first: 11 checks failed, then 24 files and 289 tests passed (recognition, referrals, Myra panels, Legal Support
Center); typecheck passed apart from the known missing browser-test package in this copy. Builder checks only. This
change goes beyond the two corrections and has not had independent review yet.

## Addendum, 2026-12-08: review of the labelled design (`71189da`), package B not accepted

Codex on a clean copy: typecheck and publication check passed; safety tests 167 passed; 210 files, 2794 tests passed.
No browser tests. Claude's review did not run. B-02 is gone and the warning shows in both conversation panels.
**Package B: CHANGES REQUIRED**, five medium findings. The builder confirmed the routing ones by running them and the
saved-pages one by reading the code.

- **B-03:** "Can you help with custody?", "Custody help please" and their Spanish forms give no links.
- **B-04:** a second topic wins over custody: "child support and custody" gives child support only; "My son was arrested
  and I need custody of his baby" gives juvenile only.
- **B-05:** saved custody pages in the Legal Support Center show without the owner's warning.
- **B-06:** "Mi ex no me deja ver a mi hija" gives no links; the English sentence does.
- **B-07:** "I am facing criminal charges and need help" and "Me acusaron de un delito y necesito ayuda" give no links.

Nothing was changed: package B has used its corrections and its approved design change, so the owner decides.

## Addendum, 2026-12-08: B-03 to B-07 corrected (`6df7560`) and a fixed pass mark (`b13d799`)

Approved by the owner ("Yes, do both").

- B-03: wording that only asks for help now counts as asking.
- B-04: when custody is named with another subject, both are shown in one list, with the custody warning.
- B-05: saved custody pages carry the owner's warning.
- B-06: "ver a mi hija / hijo" is read like the English.
- B-07: criminal-charge wording reaches the criminal pages.

Test first: 28 checks failed, then 57 files and 875 related tests passed and typecheck passed apart from the known
missing browser-test package in this copy.

Pass mark: `docs/planning/WORDING-ACCEPTANCE-LIST.md`, checked line by line by a test (79 checks). It was written after
the fixes, so it records behaviour rather than driving it; run against the detector at `71189da`, 11 lines fail, so it
does catch changes. Builder checks only.

## Addendum, 2026-12-08: Codex pass at `ecf06cd`

Package B: PASS in the combined review (211 files, 2944 tests; the referral pages opened, except LawHelp and the USCIS
page, which the tool could not open). Claude's review has not run, because other items in that review failed.

## Addendum, 2026-12-08: review of `fefc684`, one new finding

Codex: **B-08 (medium)**, and package C passed. The Nebraska "families and children" page is a custody page that is also
offered under child support and divorce, where the custody warning does not appear. Claude's review did not run. Not
changed; the owner decides.

## Addendum, 2026-12-09: B-08 ruled not a fault

The owner approved option 1: the warning stays with the custody topic and the saved page, and the page stays listed under
custody, divorce and child support. Recorded as a minor inconsistency in the future-enhancement register (row 38). No
code was changed for B-08. Package B's independent acceptance still depends on the review results.

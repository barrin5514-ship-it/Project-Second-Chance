# Future enhancement register — 2026-12-06 (overnight)

Items consciously not implemented because they are outside the approved scope, require an owner decision, or cannot be
built and independently verified before the deadlines. Nothing here is claimed as done.

| # | Item | Why deferred | What unblocks it |
| --- | --- | --- | --- |
| 1 | UI/UX refinement package: remove "Your Choice" banner, compact guidance settings, shared progress steppers, correction-field redesign, draft-editor redesign, legal-support redesign | The package explicitly requires owner approval before implementation; the approval gate has not been recorded | Owner approves the proposal and its answers (mode semantics, progress persistence, label policy) |
| 2 | Legal Resource Navigator expansion: state/county-specific aid, public-defender directories, free/affordable services, alternative resources, Spanish availability where verified | Needs an approved source allowlist and manual verification; inventing offices, phones or eligibility is prohibited | Owner names permitted sources and the verification owner |
| 3 | Justice-system assistance breadth: fines/fees hardship, identification, transportation, family and correctional resources, record-retrieval detail | Data-heavy, unverified; outside the prioritised four | Approved verified source set and content review |
| 4 | Document assistance expansion: probation/parole, sentencing/release, housing denial, fines notices, record-clearing instructions | Court notices, probation and background checks were prioritised; the rest need per-type content and tests | Owner approves the next document-type batch |
| 5 | Adaptive Myra modes (video / audio-only / text / off) with a persisted preference | Needs the owner's mode-semantics decision (audio-only keeps voice; off ends the session) and continuity tests with a live session | Owner approves semantics; live allowance confirmed |
| 6 | Saved legal resources | Needs a persistence decision (local-only vs backend) | Owner chooses; backend adds migration and tests |
| 7 | Provider-backed drafting and conversational revisions that mutate the editor | Requires live provider budget/changes beyond the single authorized test; no paid usage allowed | Owner approves drafting approach and budget |
| 8 | Authoritative RAG depth: full-text/embeddings, more jurisdictions, per-organisation Spanish availability | Source access/licensing and legal-accuracy verification are unowned | Approved sources and a legal-accuracy reviewer |
| 9 | Automated resource discovery and ongoing source updates | Explicitly a future enhancement; scraping is out of scope | Separate owner approval |
| 10 | Full screen-reader, WCAG 2.2 AA and cross-browser audit | Requires specialist review beyond automated checks | Owner schedules an audit |
| 11 | Publication-history remediation | Blocked pending owner decision; no rewrite authorized | Owner decision |

## Overnight decisions recorded

- **`.myra-auth-card` sizing fix:** content-box caused a real 5px overflow at 375px; switched to border-box with a
  Playwright regression test. Reversible, presentation-only.
- **Authoritative source audit:** reachability only; no catalog change, no accuracy claim.
- **Spanish scope boundary:** content sent to the English-only Myra and provider-returned text stays English and is
  tagged `lang="en"`; visible consent/deletion/privacy text was translated because mixed language was a real
  accessibility defect.
- **Gated work:** the three approval-gated packages were assessed and left untouched.

## 2026-12-07 addendum

Earlier rows stay as written. Rows 5 and 6 have since been built in part (standby / live / text-only states with a
provisional inactivity stop; account-saved legal resources). Owner acceptance is pending for both.

| # | Item | Why not done | What unblocks it |
| --- | --- | --- | --- |
| 12 | Check live-minute accounting against the provider's own session list, so a short call is not counted in full | New outbound use of the key; needs design and tests. Until then every started call counts as the full app cap | Owner approves server-side session-list reads |
| 13 | Provider-enforced session length for the saved persona | The token request documents a length limit only for one-off personas; the app's 2:30 stop runs in the browser | Owner approves a persona setting change, verified live |
| 14 | Audio-only low-data mode | Not verified with the provider | A live check inside an approved allowance |

## Added 2026-12-07 (not approved for the MVP, none of the six requested refinements removed)

- Live Georgia and Nebraska court retrieval: needs permitted access, terms and cost approval.
- Court information for more states: evaluate only with owner approval.

## Added 2026-12-07 from the legal coverage assessment (not approved for the MVP)

- Reviewed plain-language guides for custody, divorce, guardianship, juvenile, protective orders, debt, disability,
  immigration and housing.
- Document types, action plans and case tracking for family, housing and debt matters.
- Any direct use by minors (separate owner approval and safety review).
- Official-source retrieval inside live conversation; provider data-retention or private mode for sensitive talks.

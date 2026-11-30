# MVP Feature Tracker — 2026-11-30

Statuses distinguish implemented / locally verified / independently verified / owner accepted / future. Percentages are feature-weight estimates, not test counts.

## Approved MVP features

| Feature | Status | Evidence / next |
|---|---|---|
| Accounts, auth, sessions, private cases, encrypted documents | Implemented; locally and independently verified for accepted baseline | `33e9831`; production/private record use not authorized |
| MYRA-L1 legal intelligence and adaptive retrieval | Implemented; independently verified; local accepted baseline | `33e9831`, A7 candidate `68944b2` |
| MYRA-L2 extraction engine | Implemented; exact independent verification passed; conditional owner acceptance | Tested `7fc6c64`, evidence `2572a5b`; synthetic only |
| Encryption/persistence for extraction records | Not implemented | CP-P0/P1; owner decisions approved; awaits Codex fresh contract review |
| Extraction API/corrections | Not implemented | CP-P2..P5 |
| Document-review interface | In progress by Claude (UI-only worktree) | `feature/myra-l2-dashboard-ui`; no integrated acceptance |
| Authorized case context for Myra | Not implemented | CP-P6; reviewed entries only per OD-6 |
| Employment-notice assistance journey | UI preparation in progress | Requires persistence/API gates |
| Myra conversational integration | Prototype only | Existing Mira connection; case-aware integration not built |
| Court/official-resource guidance | Bounded research/fallback foundation only | No live court access; official lookup fallback required |
| Privacy controls, deletion, backup/recovery | Partial/existing private-document controls | R13 open; E1-S3 recovery work not complete |
| Mobile/accessibility | Existing responsive baseline; new dashboard/review UI in progress | Browser checks required |

## Owner product preferences mapped to PRD

In-scope for capstone only where dependencies permit: dashboard Option 3 professional/welcoming Myra, sidebar navigation, dedicated/floating assistant access, interactive document assistance, guided employment journey, privacy controls, responsive mobile, professional compassionate tone.

Future backlog (not authorization for scope expansion): optional Myra-guided onboarding, multilingual support, customizable notifications, progress tracking, personalized action plans, comprehensive legal-assistance referrals, full personalized dashboard, advanced voice modes, broader court assistance.

## Remaining high-level work

70–130 active hours depending on scope/parallelism. First secure vertical slice is the critical path: persistence → API → review UI → case context → employment journey → Myra grounding → verification.

# CP-P8 — real-platform timer precision measurement (2026-12-01)

Status: append-only CP-P8 evidence for the contract §19.8/A21 requirement that any timer precision tolerance be measured and documented. **This measurement is NOT a retention allowance.** Reads filter expired rows at `expires_at`; precision only describes physical-deletion latency after a timer wakeup.

## Measurement

- Environment: Windows 11, Node `v26.13.0`, single measured process on the development host (other unrelated agents/idle host activity may contribute noise).
- Command: 20 sequential `setTimeout` targets of 250 ms; each sample recorded `Date.now() - target` on fire.
- Samples (ms): `0, 1, 6, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 14, 14`
- Result: min **0 ms**, median **13 ms**, p95 **14 ms**, max **14 ms**.

## Interpretation

- Node/Windows timer wakeup lag measured in this environment was 0–14 ms at a 250 ms target. Timer splitting for long deadlines uses a 2,147,483,646 ms maximum per wakeup; each wakeup re-reads the persisted deadline, so no cumulative drift or retention extension is introduced.
- Physical deletion runs synchronously immediately after the timer callback; DB write time is additional local cost and is not a retention allowance.
- Expired data is filtered/unserved immediately at/after `expires_at` even before physical deletion completes; the measured lag is only the remaining physical-removal window.
- The 60 s degraded-retry delay after a storage/write failure is an operational recovery retry, not a planned allowance; during that window capability is degraded and data is never served. Persistent failure is disclosed as indefinite-until-recovery per the approved Option B limitation.
- No claim is made that these numbers generalise to other hardware or load conditions; CP-P8 acceptance should treat this as a measured sample, not a guarantee.

No code change accompanies this measurement; no push/merge/deploy, real records, owner runtime or provider access occurred.

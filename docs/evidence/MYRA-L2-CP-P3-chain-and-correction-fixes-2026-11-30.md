# V1–V5 review-chain and correction fixes — 2026-11-30

- V1: review continuity now decrypts and authenticates every prior review payload; tampered history blocks appends/reads.
- V2: extraction reads validate review count/revisions and authenticated review payloads; gaps fail closed.
- V3: C0 range includes LF; corrections with LF rejected.
- V4: authenticated unknown fields may be corrected.
- V5: corrections are NFC-normalized before storage and length rechecked.

Targeted store/review tests: 18/18 + typecheck pass. Full re-verification pending.

# CP-P2 replay continuity correction — 2026-11-30

Codex finding: `claim()` replay decoded the existing extraction without authenticated review-history continuity. Tampered or missing review history could be replayed.

Correction: replay now calls `reviewContinuity` before decode. Added regressions for tampered revision and missing history; claim throws integrity in both. Targeted review suite 12/12.

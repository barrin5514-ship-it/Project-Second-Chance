# Sample document "could not be read this time": finding

Found 2026-12-08 during builder browser runs. Not corrected; the owner decides.

## What happens

A fictional sample document sometimes shows **"This document could not be read this time"**. Three times in about 180
browser tests: two in the full run on `1f7b9bb` (162 passed, 10 skipped, 2 failed; both files passed when repeated, 12
of 12), and one in the contrast check on `409fb9a` (7 passed, 1 failed).

## Cause

- The failed run's disposable test database holds a failed, retryable result. Only the reader's wall time limit writes
  that kind of result.
- The limit is 8 seconds (`apps/server/src/private/extractionLimits.mjs`).
- Eight readings of the sample on an idle computer took 3.0 to 4.2 seconds. A busy computer can pass 8.

## Why it matters

The walkthrough offers **Try again** only when the request itself fails. For a stored failed result it shows no retry,
and opening the same sample again returns the same stored failure. The server already supports asking again; the
walkthrough does not use it. During a presentation that account's sample would stay unreadable. A different sample, or
a new test account, still works.

This is older code, not part of packages A, B or C.

## Options

1. **Add "Try again" to that screen**, using the server's existing retry. No change to the time limit. Recommended.
2. Raise the 8 second limit. This loosens a safety bound on the document reader.
3. Leave it: close other heavy programs before presenting and keep a second test account ready.

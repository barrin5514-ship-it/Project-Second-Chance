# Owner-approved landing assertion change — 2026-12-05

## Decision

The owner approved **Option 1** on 2026-12-05: preserve the approved landing-page design, in which the
fictional-demonstration disclosure sits in the footer, and update the obsolete mobile-viewport assertion to match
that approved placement.

## What changed

`tests/e2e/foundation.spec.ts`, test "is readable and operable on a phone viewport without horizontal scrolling".

Before: the test required the footer disclosure to be inside the initial 375×667 viewport. The owner-approved
`OWNER-REFINED-LANDING-REFERENCE-2026-12-04.png` places that disclosure in the footer, so the requirement could not
pass without changing the approved design.

After, the test still proves the disclosure is present, readable and locatable, and that the legal page is reachable:

1. the disclosure text is visible and contains "No real records";
2. it can be brought into the viewport by scrolling, then is in viewport;
3. the "Legal information, not legal advice" link has `href="/legal"`;
4. the page still has no horizontal overflow at 375×667.

No other assertion in that test or any other test was changed, weakened or removed.

## Verification

- Targeted run: 2/2 passed (chromium and chromium-narrow).
- Full browser suite on the integrated candidate: **73 passed, 0 failed, 3 skipped, natural exit 0**.
- The 3 skips are intentional project targeting, not lost coverage: two legal back/forward-cache tests run only in
  the full Chromium channel (they passed there) and one desktop picture-in-picture companion test is skipped on the
  narrow project.

## Publication artifact

The injected `.pw-browsers/` browser cache was added to `.gitignore` as generated tooling. The safety scanner is
unchanged; it still scans all tracked and untracked non-ignored files and now reports no findings.

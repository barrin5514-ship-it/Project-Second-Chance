/**
 * Owner directive 2026-12-13, R10: the corner window keeps a fixed maximum
 * height. Ten captions scroll inside it instead of growing the tile.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = [
  readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8'),
  readFileSync('apps/web/src/myra/anamTheme.css', 'utf8'),
].join('\n');

describe('bounded live corner window', () => {
  it('keeps the 320 px-wide compact call frame and a full-width 3:2 video', () => {
    // FW-1b: the call window is 320 px wide on every page. The video fills that
    // width at its own 3:2 ratio (213 px tall for a 576x384 stream), between a
    // 32 px header and the 48 px control bar, with no fixed-height gap.
    expect(css).toMatch(
      /\.myra-companion\.myra-companion-call[^{]*\{[^}]*width:\s*320px/s,
    );
    expect(css).toMatch(/aspect-ratio:\s*var\(--myra-video-ratio,\s*3 \/ 2\)/);
    expect(css).toMatch(/height:\s*32px/);
    expect(css).toMatch(/height:\s*48px/);
    expect(css).toMatch(/max-height:\s*calc\(100vh - 32px\)/);
  });

  it('clips the one caption line and gives the opened conversation its own bounded scroll box', () => {
    expect(css).toMatch(/\.anam-live-captions\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s);
    expect(css).toMatch(/\.anam-live-captions-overlay\s*\{[^}]*overflow:\s*hidden/s);
    expect(css).toMatch(/\.anam-live-conversation\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s);
  });
});

describe('pre-call privacy details (owner review 2026-12-13)', () => {
  it('draws nothing while closed, so no empty bar sits under the links', () => {
    // The "Privacy and details" link opens it; its summary is hidden, so a closed
    // box would render as an empty white strip at the bottom of the hero.
    expect(css).toMatch(/\.myra-precall-details:not\(\[open\]\)\s*\{[^}]*display:\s*none/);
  });
});

describe('expanded call window (owner live test 2026-12-14)', () => {
  it('is at least as specific as the 320 px base rule, so Expand really widens it to 480 px', () => {
    // The base rule carries :not([data-call-state='pill']); without the same
    // qualifier the later 480 px rule lost on specificity and Expand did nothing.
    expect(css).toMatch(
      /\[data-call-state='expanded'\]:not\(\[data-call-state='pill'\]\)\s*\{[^}]*width:\s*480px/,
    );
  });
});

describe('approved dashboard card corners (design freeze, owner directive 2026-12-14)', () => {
  it('rounds the welcome card at 1.5rem as in the approved reference (docs/design/approved-dashboard-2026-12-13.jpg)', () => {
    const css = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8');
    expect(css).toMatch(
      /\.myra-companion\[data-precall='true'\]\[data-layout='docked'\] \.anam-live\.myra-precall\s*\{[^}]*border-radius:\s*1\.5rem/,
    );
  });
});


describe('stack above the floating window (owner directive 2026-12-14)', () => {
  it('flows menus inside the stack only for the floating window, so the welcome-area call keeps its in-panel menu', () => {
    // A bare `.myra-call-above > .myra-call-popover { position: static }` also
    // matched the welcome-area call and dropped its menu below the panel
    // (Codex browser probe of 7cbdbec). Every flow rule must exclude it.
    const rules = [...css.matchAll(/([^{}]*\.myra-call-above[^{}]*)\{([^}]*)\}/g)];
    const flowing = rules.filter(([, , body = '']) => /position:\s*static/.test(body));
    expect(flowing.length).toBeGreaterThan(0);
    for (const [, selector = ''] of flowing) {
      for (const part of selector.split(',')) {
        expect(part).toMatch(/:not\(\[data-call-place='hero'\]\)/);
      }
    }
  });

  it('lets long notices scroll inside the stack instead of growing past the top bar', () => {
    // Codex browser probe of 7cbdbec: urgent help resources made the notices
    // 1,660 px tall, above the pinned Urgent help bar.
    const notices = [...css.matchAll(/([^{}]*\.myra-call-above > \.myra-call-notices[^{}]*)\{([^}]*)\}/g)]
      .map(([, , body]) => body)
      .join('\n');
    expect(notices).toMatch(/overflow-y:\s*auto/);
    expect(notices).toMatch(/flex:\s*0 1 auto/);
    expect(notices).not.toMatch(/overflow:\s*visible/);
  });
});

describe('welcome-area call at medium widths (owner directive 2026-12-14, CD-18)', () => {
  // Browser check on the stand-in at 900 px: the 25rem-tall 3:2 video stage was
  // 600 px wide inside a 581 px box, so the call controls, End call included,
  // were pushed out of the clipped panel. At 1400 px nothing changes.
  const hero = String.raw`\[data-call-place='hero'\]:not\(\[data-call-state='pill'\]\)`;
  it('keeps room for the call controls: the video column may shrink, the panel column may not', () => {
    expect(css).toMatch(
      new RegExp(`${hero}\\s*\\{[^}]*grid-template-columns:\\s*minmax\\(0,\\s*auto\\)\\s+minmax\\(14rem,\\s*1fr\\)`),
    );
  });

  it('sizes the Conversation and Tour menus by the panel column, not a fixed 600 px video', () => {
    // Codex verification of 460b827: with the video column shrinking, the menu's
    // calc(100% - 37.5rem - 1.5rem) left it 24 px wide at 900 px.
    const popover = [...css.matchAll(new RegExp(`${hero} \\.myra-call-popover\\s*\\{([^}]*)\\}`, 'g'))]
      .map(([, body]) => body)
      .join('\n');
    expect(popover).toMatch(/grid-column:\s*2/);
    expect(popover).not.toMatch(/37\.5rem/);
  });

  it('lets the typed-message row shrink inside a narrow menu', () => {
    // Stand-in check at 900 px: the 200 px menu held a 203 px text box (its
    // default width), so the label and box ran past the edge with a scrollbar.
    expect(css).toMatch(
      new RegExp(`${hero} \\.myra-call-popover \\.anam-live-text-row input[^{]*\\{[^}]*min-width:\\s*0`),
    );
  });

  it('lets the video stage fit its column (letterboxed, never cropped)', () => {
    const stage = [...css.matchAll(new RegExp(`${hero} \\.myra-call-stage\\s*\\{([^}]*)\\}`, 'g'))]
      .map(([, body]) => body)
      .join('\n');
    expect(stage).toMatch(/width:\s*100%/);
    expect(stage).toMatch(/min-width:\s*0/);
    expect(css).toMatch(new RegExp(`${hero} \\.myra-call-stage video\\s*\\{[^}]*object-fit:\\s*contain`));
  });
});

describe('welcome-card portrait at laptop widths (owner rehearsal 2026-12-14)', () => {
  // The navy panel starts at 42% of the card while the portrait fills 72%, so
  // below a ~960 px card (1024-1264 px windows) the panel's curve covered part
  // of Myra's face. Capping the width only when the card is narrow leaves the
  // approved 1400 px reference (960 px card, 691 px portrait) unchanged.
  const css = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8');
  const base = /\n\.myra-precall-portrait\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';

  it('keeps the approved 72% width but leaves room for the face on narrower cards', () => {
    expect(base).toMatch(/width:\s*min\(72%,\s*calc\(100% - 16\.5rem\)\)/);
  });

  it('keeps the approved face framing and fade', () => {
    expect(base).toMatch(/object-position:\s*50% 18%/);
    expect(base).toMatch(/mask-image:\s*linear-gradient\(90deg, #000 70%, transparent 100%\)/);
  });
});

describe('stacked welcome-card portrait at zoomed laptop widths (owner directive 2026-12-14)', () => {
  // Below 64rem the portrait stacks above the panel. A fixed 10rem strip was
  // right for a 344 px phone card but, stretched across a 641 px card (1366 px
  // laptop at 150% zoom, 960 px windows), cover-scaling cropped her to eyes and
  // nose. The phone's own proportion (344 x 160 = 43:20) keeps the whole face.
  const css = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8');
  const stacked = /\n  \.myra-precall-portrait\s*\{([^}]*position:\s*relative[^}]*)\}/.exec(css)?.[1] ?? '';

  it('sizes the stacked portrait by the phone reference proportion, not a fixed height', () => {
    expect(stacked).toMatch(/aspect-ratio:\s*43 \/ 20/);
    expect(stacked).toMatch(/height:\s*auto/);
    expect(stacked).toMatch(/max-height:\s*17rem/);
    expect(stacked).not.toMatch(/height:\s*10rem/);
  });
});

describe('inactive portrait shifted toward the viewer\'s left (owner inspection 2026-12-14)', () => {
  // At the 1400 px reference the navy panel's curve still touched Myra's right
  // cheek before and after a call. The owner asked to move only the inactive
  // portrait left: the card, panel, width, framing and fade stay as approved.
  const css = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8');
  const base = /\n\.myra-precall-portrait\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const stacked = /\n  \.myra-precall-portrait\s*\{([^}]*position:\s*relative[^}]*)\}/.exec(css)?.[1] ?? '';

  it('moves the side-by-side portrait left by a share of its own width, without resizing it', () => {
    expect(base).toMatch(/transform:\s*translateX\(-19%\)/);
    expect(base).toMatch(/width:\s*min\(72%,\s*calc\(100% - 16\.5rem\)\)/);
  });

  it('keeps the stacked (phone and zoomed) portrait centred, as approved', () => {
    expect(stacked).toMatch(/transform:\s*none/);
  });
});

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
  it('keeps the 320 px-wide compact window and its fixed header, video and control heights', () => {
    // FW-1 changed the corner tile from 304 px/3:2 to the owner's 320 px call
    // window. The 180 px video row keeps the whole window at 260 px.
    expect(css).toMatch(/width:\s*min\(92vw,\s*320px\)/);
    expect(css).toMatch(/height:\s*180px/);
    expect(css).toMatch(/height:\s*48px/);
    expect(css).toMatch(/max-height:\s*calc\(100vh - 32px\)/);
  });

  it('clips the one caption line and gives the opened conversation its own bounded scroll box', () => {
    expect(css).toMatch(/\.anam-live-captions\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s);
    expect(css).toMatch(/\.anam-live-captions-overlay\s*\{[^}]*overflow:\s*hidden/s);
    expect(css).toMatch(/\.anam-live-conversation\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s);
  });
});

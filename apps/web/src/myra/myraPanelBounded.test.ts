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
  it('keeps the 304 px-wide, 3:2 tile and a fixed maximum height while it scrolls', () => {
    expect(css).toMatch(/width:\s*min\(19rem,\s*calc\(100vw - 2rem\)\)/);
    expect(css).toMatch(/aspect-ratio:\s*3\s*\/\s*2/);
    expect(css).toMatch(/max-height:\s*calc\(100vh - var\(--myra-headroom, 0px\) - 2rem\)/);
    expect(css).toMatch(/overflow-y:\s*auto/);
  });

  it('clips the one caption line and gives the opened conversation its own bounded scroll box', () => {
    expect(css).toMatch(/\.anam-live-captions\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s);
    expect(css).toMatch(/\.anam-live-captions-overlay\s*\{[^}]*overflow:\s*hidden/s);
    expect(css).toMatch(/\.anam-live-conversation\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s);
  });
});

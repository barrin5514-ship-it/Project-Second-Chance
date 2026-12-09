/**
 * Phase 3 / owner requirement 3: Myra's idle presence is CSS only, costs no
 * provider minutes and needs no connection. It pauses while the page is hidden
 * and stands still for people who ask for reduced motion.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchPageVisibility } from './myraPresence';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(here, 'myraIdle.css'), 'utf8').replace(/\r\n/g, '\n');

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  setVisibility('visible');
  document.documentElement.removeAttribute('data-psc-page-hidden');
});

describe('page visibility marker', () => {
  it('marks the document while the page is hidden and clears it when it is visible again', () => {
    const stop = watchPageVisibility();
    expect(document.documentElement).not.toHaveAttribute('data-psc-page-hidden');
    setVisibility('hidden');
    expect(document.documentElement).toHaveAttribute('data-psc-page-hidden');
    setVisibility('visible');
    expect(document.documentElement).not.toHaveAttribute('data-psc-page-hidden');
    stop();
  });

  it('is already marked if the page starts hidden, and stops listening and clears the mark when stopped', () => {
    setVisibility('hidden');
    const stop = watchPageVisibility();
    expect(document.documentElement).toHaveAttribute('data-psc-page-hidden');
    stop();
    expect(document.documentElement).not.toHaveAttribute('data-psc-page-hidden');
    setVisibility('hidden');
    expect(document.documentElement).not.toHaveAttribute('data-psc-page-hidden');
  });

  it('runs on an event only: no timer or animation frame is ever started', () => {
    const interval = vi.spyOn(window, 'setInterval');
    const timeout = vi.spyOn(window, 'setTimeout');
    const frame = vi.spyOn(window, 'requestAnimationFrame');
    const stop = watchPageVisibility();
    setVisibility('hidden');
    setVisibility('visible');
    stop();
    expect(interval).not.toHaveBeenCalled();
    expect(timeout).not.toHaveBeenCalled();
    expect(frame).not.toHaveBeenCalled();
  });
});

/** Every `@media` block's body, found by brace matching (the file has no nested at-rules inside them). */
function mediaBlocks(source: string): { query: string; body: string }[] {
  const blocks: { query: string; body: string }[] = [];
  const pattern = /@media\s*([^{]+)\{/g;
  for (let match = pattern.exec(source); match !== null; match = pattern.exec(source)) {
    let depth = 1;
    let index = pattern.lastIndex;
    while (depth > 0 && index < source.length) {
      if (source[index] === '{') depth += 1;
      if (source[index] === '}') depth -= 1;
      index += 1;
    }
    blocks.push({ query: (match[1] ?? '').trim(), body: source.slice(pattern.lastIndex, index - 1) });
  }
  return blocks;
}

describe('idle presence stylesheet', () => {
  it('declares every animation only inside the no-preference media query, so reduced motion gets the still image', () => {
    const outside = mediaBlocks(css).reduce((rest, block) => rest.replace(block.body, ''), css);
    // The only thing outside is the @keyframes and the caption layering rule.
    const withoutKeyframes = outside.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    expect(withoutKeyframes).not.toMatch(/animation\s*:/);
    const blocks = mediaBlocks(css);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.query).toBe('(prefers-reduced-motion: no-preference)');
    expect(blocks[0]?.body).toMatch(/animation\s*:/);
  });

  it('animates the portrait only in the idle, stopped and error phases, never while connecting, stopping or live', () => {
    const animated = css.match(/[^{}]*\{\s*[^{}]*animation:\s*psc-myra-breathe[^{}]*\}/)?.[0] ?? '';
    expect(animated).toContain("[data-anam-phase='idle']");
    expect(animated).toContain("[data-anam-phase='stopped']");
    expect(animated).toContain("[data-anam-phase='error']");
    expect(animated).not.toMatch(/data-anam-phase='(live|connecting|stopping)'/);
    const glow = css.match(/[^{}]*::after\s*\{[^{}]*animation:\s*psc-myra-glow[^{}]*\}/)?.[0] ?? '';
    expect(glow).not.toMatch(/data-anam-phase='(live|connecting|stopping)'/);
    expect(glow).toContain("[data-anam-phase='idle']");
  });

  it('keyframes change transform and opacity only, so nothing around the portrait moves', () => {
    const keyframes = css.match(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g) ?? [];
    expect(keyframes).toHaveLength(2);
    for (const block of keyframes) {
      const properties = Array.from(block.matchAll(/([a-z-]+)\s*:/g)).map((m) => m[1]);
      for (const property of properties) expect(['transform', 'opacity']).toContain(property);
    }
    // The still image's breathing is a gentle 1 to 1.5 percent.
    const scale = Math.max(...Array.from((keyframes[0] ?? '').matchAll(/scale\(([\d.]+)\)/g)).map((m) => Number(m[1])));
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThanOrEqual(1.015);
  });

  it('pauses the animation while the page is hidden', () => {
    expect(css).toMatch(/html\[data-psc-page-hidden\][^{]*\{[^}]*animation-play-state:\s*paused/);
  });
});

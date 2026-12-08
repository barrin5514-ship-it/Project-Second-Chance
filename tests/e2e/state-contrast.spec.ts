import { test, expect, type Page } from '@playwright/test';

/**
 * Text stays readable, and focus stays visible, while a control is hovered,
 * focused or pressed. Each state is forced on every control in turn (so nothing
 * is skipped because another element covers it) and the text is measured against
 * what is behind it: WCAG AA 4.5:1, or 3:1 for large text. That includes what is
 * typed into a field, its placeholder and the chosen option of a list. A focus
 * indicator counts only if it differs from rest, reaches 3:1 against what
 * surrounds the control and is not clipped away.
 *
 * Not measured: text laid over a picture or video. This supplements a manual
 * pass; it does not certify WCAG conformance. Chromium only.
 */
const PASSWORD = 'correct horse battery staple';
const CONTROLS =
  'a[href], button:not([disabled]), summary, [role="button"], select, input:not([type="hidden"]):not([disabled]), textarea, label:has(input[type="checkbox"], input[type="radio"])';
const STATES: Array<{ name: string; pseudo: string[] }> = [
  { name: 'resting', pseudo: [] },
  { name: 'hover', pseudo: ['hover'] },
  { name: 'focus', pseudo: ['focus', 'focus-visible'] },
  { name: 'pressed', pseudo: ['hover', 'active'] },
];

/** One way a control can show focus: how it looks, and its contrast with its surroundings. */
interface Indicator {
  look: string;
  ratio: number;
}

interface Reading {
  low: string[];
  indicators: Indicator[];
}

/** Runs in the page. */
function read(probe: number): Reading {
  type Rgba = [number, number, number, number];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ink = canvas.getContext('2d', { willReadFrequently: true })!;
  const rgba = (value: string): Rgba => {
    ink.clearRect(0, 0, 1, 1);
    ink.fillStyle = '#000';
    ink.fillStyle = value;
    ink.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
    return [r!, g!, b!, a! / 255];
  };
  const over = (top: Rgba, under: Rgba): Rgba => [
    top[0] * top[3] + under[0] * (1 - top[3]),
    top[1] * top[3] + under[1] * (1 - top[3]),
    top[2] * top[3] + under[2] * (1 - top[3]),
    1,
  ];
  const light = (c: Rgba): number => {
    const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4));
    return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
  };
  const ratio = (a: Rgba, b: Rgba): number => {
    const [high, low] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
    return (high + 0.05) / (low + 0.05);
  };

  const layers = (image: string): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let part = '';
    for (const char of image) {
      depth += char === '(' ? 1 : char === ')' ? -1 : 0;
      if (char === ',' && depth === 0) {
        parts.push(part);
        part = '';
      } else part += char;
    }
    return [...parts, part];
  };
  /**
   * The worst background is the one closest in lightness to the text, which can
   * be anywhere in the range, so the whole range is kept, evenly thinned.
   */
  const spread = (all: Rgba[]): Rgba[] => {
    if (all.length <= 96) return all;
    const sorted = [...all].sort((a, b) => light(a) - light(b));
    return Array.from({ length: 96 }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / 95)]!);
  };
  /** A gradient also paints every colour between one stop and the next. */
  const along = (stops: Rgba[]): Rgba[] =>
    stops.flatMap((from, i) => {
      const to = stops[i + 1];
      if (!to) return [from];
      return Array.from({ length: 32 }, (_, step): Rgba => {
        const t = step / 32;
        const alpha = from[3] + (to[3] - from[3]) * t;
        const mix = (c: 0 | 1 | 2) => (alpha === 0 ? 0 : (from[c] * from[3] * (1 - t) + to[c] * to[3] * t) / alpha);
        return [mix(0), mix(1), mix(2), alpha];
      });
    });

  /**
   * Every colour that may sit behind `node`, or null when it is a picture. What
   * is painted at the spot counts, not only ancestors: a header can lie over a
   * dark hero that is its sibling.
   */
  const behind = (node: Element, withItself = true): Rgba[] | null => {
    node.scrollIntoView({ block: 'center', inline: 'center' });
    const box = node.getBoundingClientRect();
    const painted = document.elementsFromPoint(box.left + Math.min(box.width / 2, 8), box.top + box.height / 2);
    const from = painted.indexOf(node);
    let chain: Element[] = from < 0 ? [] : painted.slice(from).reverse();
    if (chain.length === 0) for (let at: Element | null = node; at; at = at.parentElement) chain.unshift(at);
    // What surrounds a control is everything under it, without the control or its content.
    if (!withItself) chain = chain.filter((at) => !node.contains(at));
    let colours: Rgba[] = [[255, 255, 255, 1]];
    let picture = false;
    for (const at of chain) {
      const style = getComputedStyle(at);
      if (at !== node && ['IMG', 'VIDEO', 'CANVAS', 'PICTURE', 'svg'].includes(at.tagName)) {
        picture = true;
        continue;
      }
      const fill = rgba(style.backgroundColor);
      if (fill[3] > 0) colours = colours.map((c) => over(fill, c));
      if (fill[3] === 1) picture = false;
      if (style.backgroundImage.includes('url(')) picture = true;
      // Gradient layers stack: the last one listed is painted first.
      for (const layer of layers(style.backgroundImage).reverse()) {
        if (!layer.includes('gradient(')) continue;
        // A soft glow only counts as strongly as it is where the text is.
        const glow = layer.match(
          /^\s*radial-gradient\(([\d.]+)px ([\d.]+)px at (-?[\d.]+)% (-?[\d.]+)%, (rgba?\([^()]*\)), rgba\(0, 0, 0, 0\) ([\d.]+)%\)\s*$/,
        );
        if (glow) {
          const area = at.getBoundingClientRect();
          const x = area.left + (Number(glow[3]) / 100) * area.width;
          const y = area.top + (Number(glow[4]) / 100) * area.height;
          const near = Math.hypot(
            (Math.max(box.left, Math.min(x, box.right)) - x) / Number(glow[1]),
            (Math.max(box.top, Math.min(y, box.bottom)) - y) / Number(glow[2]),
          );
          const strength = Math.max(0, 1 - near / (Number(glow[6]) / 100));
          const tint = rgba(glow[5]!);
          colours = colours.map((c) => over([tint[0], tint[1], tint[2], tint[3] * strength], c));
          continue;
        }
        const stops = (layer.match(/(?:rgba?|color|oklab|oklch|hsla?)\([^()]*\)/g) ?? []).map(rgba);
        if (stops.length === 0) continue;
        colours = spread(along(stops).flatMap((s) => colours.map((c) => over(s, c))));
        if (stops.every((s) => s[3] === 1)) picture = false;
      }
    }
    return picture ? null : colours;
  };

  const el = document.querySelector<HTMLElement>(`[data-psc-probe="${probe}"]`);
  if (!el) return { low: [], indicators: [] };

  const low: string[] = [];
  const check = (holder: Element, words: string, colour: string, opacity = 1): void => {
    const backs = behind(holder);
    if (!backs) return;
    const own = getComputedStyle(holder);
    let alpha = opacity;
    for (let at: Element | null = holder; at; at = at.parentElement) alpha *= Number(getComputedStyle(at).opacity);
    const ink = rgba(colour);
    const worst = Math.min(...backs.map((back) => ratio(over([ink[0], ink[1], ink[2], ink[3] * alpha], back), back)));
    const size = parseFloat(own.fontSize);
    const need = size >= 24 || (size >= 18.66 && Number(own.fontWeight) >= 700) ? 3 : 4.5;
    if (worst < need - 0.01) low.push(`"${words.slice(0, 50)}" ${worst.toFixed(2)}:1 (needs ${need}:1)`);
  };
  const shown = (holder: Element): boolean => {
    if (!holder.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const box = holder.getBoundingClientRect();
    return box.width > 2 && box.height > 2 && box.right > 0 && box.bottom + window.scrollY > 0;
  };

  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const words = (text.textContent ?? '').trim().replace(/\s+/g, ' ');
    const holder = text.parentElement;
    if (!words || !/[\p{L}\p{N}]/u.test(words) || !holder || holder.tagName === 'OPTION') continue;
    if (shown(holder)) check(holder, words, getComputedStyle(holder).color);
  }

  // Field text is not a text node, so it is read from the field itself.
  const noText = ['checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden'];
  if (el instanceof HTMLSelectElement && shown(el)) {
    check(el, el.selectedOptions[0]?.text ?? '(chosen option)', getComputedStyle(el).color);
  } else if ((el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !noText.includes(el.type))) && shown(el)) {
    check(el, el.value || '(typed text)', getComputedStyle(el).color);
    if (el.placeholder && !el.value) {
      const hint = getComputedStyle(el, '::placeholder');
      check(el, el.placeholder, hint.color, Number(hint.opacity));
    }
  }

  const style = getComputedStyle(el);
  /** Contrast with the surroundings; over a picture it cannot be measured, so it is not refused. */
  const against = (colour: string, inside: boolean): number => {
    const backs = behind(el, inside);
    if (!backs) return 21;
    const ink = rgba(colour);
    return Math.min(...backs.map((back) => ratio(over(ink, back), back)));
  };
  /** True when every side of the outline falls outside a box that cuts off its content. */
  const clipped = (offset: number): boolean => {
    if (offset < 0) return false;
    const own = el.getBoundingClientRect();
    for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
      const overflow = getComputedStyle(at);
      if (overflow.overflowX === 'visible' && overflow.overflowY === 'visible') continue;
      const area = at.getBoundingClientRect();
      if (
        area.left >= own.left - offset &&
        area.top >= own.top - offset &&
        area.right <= own.right + offset &&
        area.bottom <= own.bottom + offset
      ) {
        return true;
      }
    }
    return false;
  };

  const indicators: Indicator[] = [];
  // A mark further than this from the control, or a ring thicker than that, is not taken to mark it.
  const NEAR = 8;
  const THICKEST = 12;
  const offset = parseFloat(style.outlineOffset);
  const width = parseFloat(style.outlineWidth);
  let outline: Indicator = { look: 'none', ratio: 0 };
  // At least 2px must be left showing inside any box that cuts off its content.
  const displaced = offset > NEAR || clipped(offset < 0 ? offset : offset + 1);
  if (style.outlineStyle === 'auto') {
    // The browser draws this ring in two tones, so its one colour cannot be measured against the
    // surroundings; it must still be near the control, left showing and not made see-through.
    outline = { look: 'auto', ratio: displaced || rgba(style.outlineColor)[3] < 0.5 ? 0 : 21 };
  } else if (style.outlineStyle !== 'none' && width >= 2) {
    outline = {
      look: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
      ratio: displaced ? 0 : against(style.outlineColor, offset < 0),
    };
  }
  indicators.push(outline);
  // A shadow counts only as a solid ring on the control itself: not moved to one side,
  // not blurred, at least 2px thick and left showing. Anything else is refused.
  const shadows = layers(style.boxShadow).map((shadow) => {
    const colour = shadow.match(/(?:rgba?|color|oklab|oklch|hsla?)\([^()]*\)/)?.[0];
    if (!colour) return 0;
    const lengths = shadow.replace(colour, '').match(/-?[\d.]+(?:e\+?-?\d+)?px/g) ?? [];
    const [x = 0, y = 0, blur = 0, reach = 0] = lengths.map(parseFloat);
    const inside = /\binset\b/.test(shadow);
    if (x !== 0 || y !== 0 || blur !== 0 || reach < 2 || reach > THICKEST || (!inside && clipped(1))) return 0;
    return against(colour, inside);
  });
  indicators.push({ look: style.boxShadow, ratio: Math.max(0, ...shadows) });
  indicators.push({
    look: `${style.borderTopColor} ${style.borderTopWidth}`,
    ratio: parseFloat(style.borderTopWidth) > 0 ? against(style.borderTopColor, false) : 0,
  });
  return { low, indicators };
}

async function audit(page: Page, where: string, found: Set<string>): Promise<void> {
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  const total = await page.evaluate((selector) => {
    let n = 0;
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      el.removeAttribute('data-psc-probe');
      if (el.checkVisibility({ checkVisibilityCSS: true })) el.setAttribute('data-psc-probe', String(n++));
    }
    return n;
  }, CONTROLS);
  expect(total, `${where} has controls to measure`).toBeGreaterThan(0);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  for (let probe = 0; probe < total; probe++) {
    const { nodeId } = await cdp.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: `[data-psc-probe="${probe}"]`,
    });
    if (!nodeId) continue;
    const label = await page.evaluate((n) => {
      const el = document.querySelector<HTMLElement>(`[data-psc-probe="${n}"]`)!;
      const kind = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
      return `${kind} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
    }, probe);
    let resting: Indicator[] = [];
    for (const state of STATES) {
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: state.pseudo });
      const reading = await page.evaluate(read, probe);
      for (const line of reading.low) found.add(`${where} [${state.name}] ${label}: ${line}`);
      if (state.name === 'resting') resting = reading.indicators;
      const seen = reading.indicators.some((now, kind) => now.look !== resting[kind]?.look && now.ratio >= 3);
      if (state.name === 'focus' && !label.startsWith('label.') && !seen) {
        const best = Math.max(0, ...reading.indicators.map((now) => now.ratio));
        found.add(`${where} [focus] ${label}: no visible focus indicator (best ${best.toFixed(2)}:1, needs 3:1)`);
      }
    }
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
  }
  await cdp.detach();
}

async function visit(page: Page, route: string, found: Set<string>): Promise<void> {
  await page.goto(route);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  await audit(page, route, found);
}

test.describe('readable interactive states', () => {
  test.setTimeout(600_000);

  // The check is only worth something if it notices what is wrong.
  test('reports faint field text and faint or hidden focus indicators', async ({ page }) => {
    await page.setContent(`
      <style>
        body { background: #fffdf8; color: #102237; font: 16px sans-serif; }
        input, select, button { background: #fff; color: #102237; border: 1px solid #102237; margin: 12px; }
        #value { color: #cfcfcf; }
        #placeholder::placeholder { color: #d4d4d4; }
        #select { color: #cfcfcf; }
        #faint:focus-visible { outline: 3px solid #f6dfa4; outline-offset: 2px; }
        #clear:focus-visible { outline: 3px solid transparent; outline-offset: 2px; }
        .clip { overflow: hidden; display: inline-block; margin: 12px; }
        .clip button { margin: 0; }
        #clipped:focus-visible { outline: 3px solid #1b5fd1; outline-offset: 4px; }
        #good:focus-visible { outline: 3px solid #1b5fd1; outline-offset: 2px; }
        /* Readable against both ends of the gradient, invisible half way along it. */
        #between { color: #757575; background: linear-gradient(90deg, #000, #fff); }
        #nothing:focus-visible { outline: none; box-shadow: 0 0 0 0 #000; }
        .clip.tight button { display: block; }
        #cut:focus-visible { outline: none; box-shadow: 0 0 0 4px #1b5fd1; }
        #ring:focus-visible { outline: none; box-shadow: 0 0 0 3px #1b5fd1; }
        /* Drawn inside the edge, so the clipping box cannot cut it off. */
        #inner:focus-visible { outline: none; box-shadow: inset 0 0 0 3px #1b5fd1; }
        /* Painted, but not as a mark on the control: far away, to one side, a haze, or a 1px sliver. */
        #afar:focus-visible { outline: none; box-shadow: 10000px 0 0 2px #000; }
        #aside:focus-visible { outline: none; box-shadow: 60px 0 0 3px #1b5fd1; }
        #hazy:focus-visible { outline: none; box-shadow: 0 0 80px 2px #000; }
        #adrift:focus-visible { outline: 3px solid #1b5fd1; outline-offset: 10000px; }
        .clip.sliver { padding: 1px; }
        #sliver:focus-visible { outline: none; box-shadow: 0 0 0 4px #1b5fd1; }
        /* The browser's own ring is held to the same rules. */
        #autogood:focus-visible { outline: auto; }
        #autoafar:focus-visible { outline: auto; outline-offset: 10000px; }
        #autocut:focus-visible { outline: auto; outline-offset: 4px; }
        #autoclear:focus-visible { outline: 3px auto transparent; }
      </style>
      <input id="value" aria-label="value" value="Typed words">
      <input id="placeholder" aria-label="placeholder" placeholder="Hint words">
      <select id="select" aria-label="select"><option>Chosen words</option></select>
      <button id="faint">faint</button>
      <button id="clear">clear</button>
      <span class="clip"><button id="clipped">clipped</button></span>
      <button id="good">good</button>
      <button id="between">between words</button>
      <button id="nothing">nothing</button>
      <span class="clip tight"><button id="cut">cut</button></span>
      <button id="ring">ring</button>
      <span class="clip tight"><button id="inner">inner</button></span>
      <button id="afar">afar</button>
      <button id="aside">aside</button>
      <button id="hazy">hazy</button>
      <button id="adrift">adrift</button>
      <span class="clip tight sliver"><button id="sliver">sliver</button></span>
      <button id="autogood">autogood</button>
      <button id="autoafar">autoafar</button>
      <span class="clip tight"><button id="autocut">autocut</button></span>
      <button id="autoclear">autoclear</button>`);
    const found = new Set<string>();
    await audit(page, 'self', found);
    const report = [...found].join(String.fromCharCode(10));

    expect(report).toContain('"Typed words"');
    expect(report).toContain('"Hint words"');
    expect(report).toContain('"Chosen words"');
    for (const name of ['faint', 'clear', 'clipped', 'nothing', 'cut', 'afar', 'aside', 'hazy', 'adrift', 'sliver', 'autoafar', 'autocut', 'autoclear']) {
      expect.soft(report).toContain(`[focus] button. "${name}": no visible focus indicator`);
    }
    expect.soft(report).toContain('"between words" 1.');
    expect(report).not.toContain('"good"');
    expect(report).not.toContain('"ring": no visible focus indicator');
    expect(report).not.toContain('"inner": no visible focus indicator');
    expect(report).not.toContain('"autogood": no visible focus indicator');
  });

  test('signed-out screens', async ({ page }) => {
    const found = new Set<string>();
    for (const route of ['/', '/account', '/legal', '/dashboard']) await visit(page, route, found);
    expect([...found]).toEqual([]);
  });

  test('signed-in screens', async ({ page }) => {
    await page.goto('/account');
    await page.locator('#create-email').fill(`states-${Date.now()}-${test.info().project.name}@example.test`);
    await page.locator('#create-password').fill(PASSWORD);
    await page.locator('#create-password').press('Enter');
    await page.waitForURL(/\/dashboard$/);

    const found = new Set<string>();
    for (const route of [
      '/dashboard',
      '/dashboard/review',
      '/dashboard/employment-notice',
      '/dashboard/action-plan',
      '/dashboard/court-records',
      '/dashboard/legal-support',
      '/dashboard/privacy',
      '/dashboard/assistant',
      '/dashboard/settings',
      '/account',
      '/cases',
      '/legal',
      '/myra',
    ]) {
      await visit(page, route, found);
    }

    // Screens that only appear after an action, including selected states.
    await page.goto('/dashboard/employment-notice');
    await page.getByRole('button', { name: /^Open: Employment/ }).click();
    await expect(page.getByRole('heading', { name: /step 3 of 5/i })).toBeVisible({ timeout: 20_000 });
    await audit(page, 'employment step 3', found);
    await page.getByRole('button', { name: 'Continue to check and correct' }).click();
    await page.getByRole('button', { name: 'This is correct' }).first().click();
    await audit(page, 'employment step 4', found);
    await page.getByRole('button', { name: 'Continue to summary' }).click();
    await audit(page, 'employment step 5', found);

    expect([...found]).toEqual([]);
  });

  test('conversation help, court records and the plan note', async ({ page }) => {
    await page.goto('/account');
    await page.locator('#create-email').fill(`help-${Date.now()}-${test.info().project.name}@example.test`);
    await page.locator('#create-password').fill(PASSWORD);
    await page.locator('#create-password').press('Enter');
    await page.waitForURL(/\/dashboard$/);

    const found = new Set<string>();
    await page.goto('/dashboard/assistant');
    const guide = page.locator('#dash-main');
    // A box that still has the cursor would already show its focus ring at rest.
    const look = async (where: string) => {
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await audit(page, where, found);
    };
    const box = guide.getByRole('textbox', { name: /type a question/i });
    const ask = async (words: string) => {
      await box.fill(words);
      await box.press('Enter');
    };
    await ask('I sent my reply');
    await expect(guide.getByRole('button', { name: 'Yes, mark it done' })).toBeVisible();
    await look('guide check-in');
    await ask('I need a lawyer');
    const resources = guide.locator('.myra-resources');
    await resources.getByRole('button', { name: /^Save: / }).first().click();
    await expect(resources.getByText('Saved to your account')).toBeVisible();
    await look('guide resources');
    await ask('Help me find my court case');
    await expect(guide.getByRole('link', { name: 'Open Court Records' })).toBeVisible();
    await look('guide court link');

    await page.goto('/dashboard/court-records');
    await page.getByLabel('Name or details').fill('Rivera');
    await page.getByRole('button', { name: 'Search sample records' }).click();
    await page.getByRole('radio').first().check();
    await page.getByRole('button', { name: 'Select this candidate' }).click();
    await page.getByRole('button', { name: 'Add to my action plan' }).click();
    await expect(page.getByText(/Added to your action plan/)).toBeVisible();
    await look('court record chosen');
    // An in-app link keeps the record, which is held for this visit only.
    // On a phone that link is behind the Menu button.
    const menu = page.getByRole('button', { name: 'Menu' });
    if (await menu.isVisible()) await menu.click();
    await page.locator('a[href="/dashboard/action-plan"]').filter({ visible: true }).first().click({ timeout: 20_000 });
    await expect(page.getByRole('region', { name: 'From your court search' })).toBeVisible();
    await look('plan with court note');

    expect([...found]).toEqual([]);
  });
});

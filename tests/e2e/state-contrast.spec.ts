import { test, expect, type Page } from '@playwright/test';

/**
 * Text stays readable, and focus stays visible, while a control is hovered,
 * focused or pressed. Each state is forced on every control in turn (so nothing
 * is skipped because another element covers it) and the text is measured against
 * what is behind it: WCAG AA 4.5:1, or 3:1 for large text.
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

interface Reading {
  low: string[];
  ring: string;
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
  /** The darkest and lightest candidates are the only ones that can be worst. */
  const extremes = (all: Rgba[]): Rgba[] => {
    if (all.length <= 24) return all;
    const sorted = [...all].sort((a, b) => light(a) - light(b));
    return [...sorted.slice(0, 12), ...sorted.slice(-12)];
  };

  /**
   * Every colour that may sit behind `node`, or null when it is a picture. What
   * is painted at the spot counts, not only ancestors: a header can lie over a
   * dark hero that is its sibling.
   */
  const behind = (node: Element): Rgba[] | null => {
    node.scrollIntoView({ block: 'center', inline: 'center' });
    const box = node.getBoundingClientRect();
    const painted = document.elementsFromPoint(box.left + Math.min(box.width / 2, 8), box.top + box.height / 2);
    const from = painted.indexOf(node);
    let chain: Element[] = from < 0 ? [] : painted.slice(from).reverse();
    if (chain.length === 0) for (let at: Element | null = node; at; at = at.parentElement) chain.unshift(at);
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
        colours = extremes(stops.flatMap((s) => colours.map((c) => over(s, c))));
        if (stops.every((s) => s[3] === 1)) picture = false;
      }
    }
    return picture ? null : colours;
  };

  const el = document.querySelector(`[data-psc-probe="${probe}"]`);
  if (!el) return { low: [], ring: '' };
  const style = getComputedStyle(el);
  const outline =
    style.outlineStyle !== 'none' && (style.outlineStyle === 'auto' || parseFloat(style.outlineWidth) >= 2)
      ? `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`
      : 'none';
  const low: string[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const words = (text.textContent ?? '').trim().replace(/\s+/g, ' ');
    const holder = text.parentElement;
    if (!words || !/[\p{L}\p{N}]/u.test(words) || !holder || holder.tagName === 'OPTION') continue;
    if (!holder.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const box = holder.getBoundingClientRect();
    if (box.width <= 2 || box.height <= 2 || box.right <= 0 || box.bottom + window.scrollY <= 0) continue;
    const backs = behind(holder);
    if (!backs) continue;
    const own = getComputedStyle(holder);
    let alpha = 1;
    for (let at: Element | null = holder; at; at = at.parentElement) alpha *= Number(getComputedStyle(at).opacity);
    const colour = rgba(own.color);
    const worst = Math.min(
      ...backs.map((back) => ratio(over([colour[0], colour[1], colour[2], colour[3] * alpha], back), back)),
    );
    const size = parseFloat(own.fontSize);
    const need = size >= 24 || (size >= 18.66 && Number(own.fontWeight) >= 700) ? 3 : 4.5;
    if (worst < need - 0.01) low.push(`"${words.slice(0, 50)}" ${worst.toFixed(2)}:1 (needs ${need}:1)`);
  }
  return { low, ring: `${outline} | ${style.boxShadow} | ${style.borderTopColor} ${style.borderTopWidth}` };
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
    let restingRing = '';
    for (const state of STATES) {
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: state.pseudo });
      const reading = await page.evaluate(read, probe);
      for (const line of reading.low) found.add(`${where} [${state.name}] ${label}: ${line}`);
      if (state.name === 'resting') restingRing = reading.ring;
      if (state.name === 'focus' && !label.startsWith('label.') && reading.ring === restingRing) {
        found.add(`${where} [focus] ${label}: no visible focus indicator`);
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
});

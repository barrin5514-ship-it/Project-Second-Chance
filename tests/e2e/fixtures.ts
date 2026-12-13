import { test as base, expect, type Locator } from '@playwright/test';

export * from '@playwright/test';

/**
 * UX-1 start sequence: turn on the microphone, wait until the app can hear the
 * fake device, tick consent, then start. No provider is contacted here.
 */
export async function startLiveAttempt(container: Locator): Promise<void> {
  const turnOn = container.getByRole('button', { name: 'Turn on microphone' });
  if ((await turnOn.count()) > 0) {
    await turnOn.first().click();
    await expect(container.getByText('✓ We can hear you')).toBeVisible({ timeout: 15_000 });
  }
  await container.getByRole('checkbox').check();
  await container.getByRole('button', { name: 'Start conversation' }).click();
}

/**
 * A signed-in account that has not yet chosen sees the one-time Myra
 * introduction before the dashboard (Phase 3). Most browser specs are about
 * what comes after it, so they start as an account that already chose "Skip".
 * The choice lives in the browser (psc.myra.intro.account.<id>); this answers a
 * read of that key only, writes nothing, and changes no product code. A spec
 * about the introduction itself opts out with `await showMyraIntro(page)`.
 */
const SKIP_INTRO_SCRIPT = `(() => {
  const real = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) {
    if (typeof key === 'string' && key.indexOf('psc.myra.intro.account.') === 0 && !window.__PSC_E2E_SHOW_INTRO) {
      return 'skip';
    }
    return real.call(this, key);
  };
})();`;

export async function skipMyraIntro(target: { addInitScript(script: string): Promise<unknown> }): Promise<void> {
  await target.addInitScript(SKIP_INTRO_SCRIPT);
}

/** For specs about the introduction: the reads above fall through to real storage. */
export async function showMyraIntro(target: { addInitScript(script: string): Promise<unknown> }): Promise<void> {
  await target.addInitScript('window.__PSC_E2E_SHOW_INTRO = true;');
}

export const test = base.extend({
  context: async ({ context }, use) => {
    await skipMyraIntro(context);
    await use(context);
  },
});

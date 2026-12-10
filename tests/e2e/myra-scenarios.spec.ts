import { test, expect, type Page } from './fixtures';

/**
 * The owner's three testing scenarios (2026-12-10) on the written assistant,
 * which is what remains when live Myra is unavailable. Fictional data only; no
 * provider, no microphone.
 */
const PASSWORD = 'correct horse battery staple';

async function createAccount(page: Page, label: string): Promise<void> {
  await page.goto('/account');
  await page.locator('#create-email').fill(`${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const guide = (page: Page) => page.getByRole('region', { name: /step by step|paso a paso/i });

async function say(page: Page, text: string, send: string = 'Send'): Promise<void> {
  const form = page.locator('.assistant-chat:visible').first();
  await form.getByRole('textbox').fill(text);
  await form.getByRole('button', { name: send, exact: true }).click();
}

const stepButton = (page: Page, index: number) => guide(page).getByRole('listitem').nth(index).getByRole('button');

for (const size of [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 375, height: 700 },
]) {
  test.describe(`Myra scenarios, ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('Jordan: asks, lays out steps, and keeps them in reach on each page', async ({ page }) => {
      await createAccount(page, `jordan-${size.name}`);
      await page.goto('/dashboard/assistant');
      await say(page, "Myra, I'm having trouble finding employment because of my background. Can you help me?");
      await expect(guide(page).getByText('What happened most recently?')).toBeVisible();
      await guide(page).getByRole('button', { name: 'An employer sent me a notice about my background' }).click();
      await stepButton(page, 0).click();
      await expect(page).toHaveURL(/\/dashboard\/employment-notice$/);
      // The next step is on the page itself, without asking again.
      await expect(guide(page).getByText('Step 2 of 4', { exact: false })).toBeVisible();
      await guide(page).getByRole('button', { name: 'Done here, show the next step' }).click();
      await guide(page).getByRole('button', { name: 'Open Action plan' }).click();
      await expect(page).toHaveURL(/\/dashboard\/action-plan$/);
      await guide(page).getByRole('button', { name: 'Open Legal Support Center' }).click();
      await expect(page).toHaveURL(/\/dashboard\/legal-support$/);
      await expect(guide(page)).toContainText('That was the last step.');
    });

    test('Sofia: the same in Spanish', async ({ page }) => {
      await createAccount(page, `sofia-${size.name}`);
      await page.goto('/dashboard/assistant');
      await page.getByRole('button', { name: /español/i }).first().click();
      await say(page, 'Myra, necesito ayuda para entender este documento.', 'Enviar');
      await expect(guide(page).getByText('¿Qué tipo de papel es?')).toBeVisible();
      await guide(page).getByRole('button', { name: 'De un empleador' }).click();
      await expect(guide(page)).toContainText('no es asesoría legal');
      await stepButton(page, 0).click();
      await expect(page).toHaveURL(/\/dashboard\/employment-notice$/);
      await expect(guide(page).getByText('Paso 2 de 3', { exact: false })).toBeVisible();
    });

    test('Marcus: reaches the practice case, its timeline and the report preview', async ({ page }) => {
      await createAccount(page, `marcus-${size.name}`);
      await page.goto('/dashboard/assistant');
      await say(page, "Myra, I have several court documents and I don't understand how everything fits together.");
      await guide(page).getByRole('button', { name: 'Preparing a summary for an attorney' }).click();
      await expect(guide(page)).toContainText('not read from your files');
      await stepButton(page, 0).click();
      await expect(page).toHaveURL(/\/dashboard\/case-review$/);
      await page.getByRole('button', { name: 'Open the practice case' }).click();
      await expect(page.getByRole('heading', { level: 3, name: 'Timeline' })).toBeVisible();
      await expect(guide(page).getByText('Step 2 of 3', { exact: false })).toBeVisible();
      await page.getByRole('button', { name: 'Preview the report' }).click();
      await expect(page.getByRole('heading', { name: 'Report preview' })).toBeVisible();
    });
  });
}

// CR-15: in Spanish the longer status words ran under the close button.
for (const size of [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 375, height: 700 },
]) {
  test(`${size.name}: the Spanish status never sits under the close button`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/legal');
    await page.getByRole('button', { name: /español/i }).first().click();
    const host = page.locator('[data-myra-companion]');
    await expect(host).toHaveAttribute('data-state', 'minimised');
    const chip = (await host.locator('.myra-companion-status').boundingBox())!;
    const close = (await host.locator('.myra-companion-close').boundingBox())!;
    const apart =
      chip.x + chip.width <= close.x || close.x + close.width <= chip.x ||
      chip.y + chip.height <= close.y || close.y + close.height <= chip.y;
    expect(apart, 'status chip clear of the close button').toBe(true);
  });
}

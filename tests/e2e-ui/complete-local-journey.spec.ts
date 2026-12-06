import { expect, test } from '@playwright/test';

/**
 * One complete local guided journey: onboarding choice -> document review ->
 * local read-aloud -> action plan -> legal support -> privacy -> completion.
 * Synthetic UI-only data; no live Myra, microphone or provider request.
 */
test.describe('complete local guided journey', () => {
  test('guides a visitor from onboarding through review, read-aloud, action plan, support and privacy', async ({ page }) => {
    const providerRequests: string[] = [];
    page.on('request', (request) => {
      if (/anam\.ai|\/api\/anam|\/api\/myra\/(conversation|guidance)/.test(request.url())) {
        providerRequests.push(request.url());
      }
    });
    await page.addInitScript(() => {
      class FakeUtterance {
        text: string;
        rate = 1;
        onend: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      }
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          speak: (utterance: { text: string }) => {
            (window as unknown as { __pscSpoken?: string }).__pscSpoken = utterance.text;
          },
          cancel: () => undefined,
        },
      });
    });

    await page.goto('/dashboard?guidance=guided', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /start with the fictional notice/i })).toBeVisible();
    await page.getByRole('button', { name: /open document review/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/review$/);

    await expect(page.getByRole('heading', { level: 1, name: /document review/i })).toBeVisible();
    await page.getByRole('button', { name: /run the fictional review/i }).click();
    await expect(page.getByRole('heading', { name: /review what myra found/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /read this review aloud/i })).toBeVisible();
    await page.getByRole('button', { name: /read this review aloud/i }).click();
    const spoken = await page.evaluate(() => (window as unknown as { __pscSpoken?: string }).__pscSpoken ?? '');
    expect(spoken).toMatch(/organization name/i);
    expect(spoken).toMatch(/not legal advice/i);

    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await expect(page.getByRole('heading', { name: /check what the review found/i })).toBeVisible();
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await expect(page.getByRole('heading', { name: /turn the review into next steps/i })).toBeVisible();
    await page.getByRole('button', { name: /open the action plan/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/action-plan$/);
    await expect(page.getByRole('heading', { level: 1, name: /your action plan/i })).toBeVisible();
    await expect(page.getByText(/possible steps, not legal advice/i)).toBeVisible();

    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await expect(page.getByRole('heading', { name: /find qualified human support/i })).toBeVisible();
    await page.getByRole('button', { name: /open legal support/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/legal-support$/);
    await expect(page.getByRole('heading', { level: 1, name: /legal support center/i })).toBeVisible();

    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await expect(page.getByRole('heading', { name: /review your privacy choices/i })).toBeVisible();
    await page.getByRole('button', { name: /open privacy and my data/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/privacy$/);
    await expect(page.getByRole('heading', { level: 1, name: /privacy and your data/i })).toBeVisible();

    await page.getByRole('button', { name: /finish guided tour/i }).click();
    const completion = page.getByRole('heading', { name: /you worked through the guided steps/i });
    await expect(completion).toBeVisible();
    await expect(completion).toBeFocused();
    expect(providerRequests).toEqual([]);
  });


test('guides manual entry one question at a time and saves only as unconfirmed', async ({ page }) => {
  const providerRequests: string[] = [];
  page.on('request', (request) => {
    if (/anam\.ai|\/api\/anam|\/api\/myra\/(conversation|guidance)/.test(request.url())) providerRequests.push(request.url());
  });
  await page.goto('/dashboard/review', { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: /no readable text/i }).check();
  await page.getByRole('button', { name: /guide me through one detail/i }).click();
  const heading = page.getByRole('heading', { name: /guided entry: step 1 of 4/i });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await page.getByRole('combobox', { name: /detail/i }).selectOption('case-number');
  await page.getByRole('button', { name: /next question/i }).click();
  await page.getByRole('spinbutton', { name: /page it is on/i }).fill('2');
  await page.getByRole('button', { name: /next question/i }).click();
  await page.getByRole('textbox', { name: /what the document says/i }).fill('FICT-0001 (fictional)');
  await page.getByRole('button', { name: /next question/i }).click();
  await expect(page.getByRole('heading', { name: /guided entry: review before saving/i })).toBeVisible();
  await expect(page.getByText(/FICT-0001 \(fictional\)/)).toBeVisible();
  await page.getByRole('button', { name: /save as unconfirmed/i }).click();
  await expect(page.getByRole('list', { name: /waiting for you to confirm/i })).toContainText(/FICT-0001/);
  expect(providerRequests).toEqual([]);
});
});

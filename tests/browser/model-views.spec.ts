// Model views in the browser (#121): the poster first, swapped for the live
// model the first time it comes into view and never unloaded; a model that
// fails to load leaves the poster. The model-views fixture's Turntable has a
// boxed Model view on its Case Surface, below the fold at this viewport.
// Its model is served from the fixture repo (tests/support/model-views.ts).
import { expect, test, type Page } from '@playwright/test';
import { serveModels } from '../support/model-views.ts';

test.use({ viewport: { width: 1280, height: 600 } });

const MANIFEST = 'https://raw.githubusercontent.com/sirmeili/turntable/main/hardware/case/manifest.json';

/** The Case Surface's Model view, its poster and its live model's frame. */
function caseView(page: Page) {
  const view = page.locator('.surface-card', { has: page.getByRole('heading', { name: 'Case', exact: true }) }).locator('.model-view');
  return { view, poster: view.getByRole('img', { name: "The turntable's case" }), live: view.locator('iframe') };
}

test('shows the poster first, then the live model once it scrolls into view, and keeps it', async ({ page }) => {
  const served = await serveModels(page);
  await page.goto('/projects/turntable/');
  const { view, poster, live } = caseView(page);

  await expect(view).not.toBeInViewport();
  expect(served.requested).toEqual([]);
  await expect(live).toHaveCount(0);

  await view.scrollIntoViewIfNeeded();
  await expect(live).toBeVisible({ timeout: 30_000 });
  await expect(poster).not.toBeVisible();
  expect(served.requested).toContain(MANIFEST);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(view).not.toBeInViewport();
  await page.waitForTimeout(500);
  await expect(live).toHaveCount(1);
  await view.scrollIntoViewIfNeeded();
  await expect(live).toBeVisible();
});

test('keeps the poster, with no message, when the model fails to load', async ({ page }) => {
  const served = await serveModels(page, (url) => url === MANIFEST && { status: 404 });
  await page.goto('/projects/turntable/');
  const { view, poster, live } = caseView(page);
  const before = await view.innerText();

  await view.scrollIntoViewIfNeeded();
  await expect.poll(() => served.requested).toContain(MANIFEST);

  await expect(live).toHaveCount(0, { timeout: 30_000 });
  await expect(poster).toBeVisible();
  expect(await view.innerText()).toBe(before);
});

test.describe('with JS off', () => {
  test.use({ javaScriptEnabled: false });

  test('shows only the poster', async ({ page }) => {
    await page.goto('/projects/turntable/');
    const { view, poster, live } = caseView(page);

    await view.scrollIntoViewIfNeeded();
    await expect(poster).toBeVisible();
    await expect(live).toHaveCount(0);
  });
});

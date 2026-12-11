// Model views in Custom sections (#123): a cards image and the prose image
// swap for the live model the first time they come into view, as on a
// Surface, and the prose image keeps its side. The model-views fixture's Lamp
// has both, below the fold at this viewport; its model is served from the
// fixture repo (tests/support/model-views.ts).
import { expect, test, type Page } from '@playwright/test';
import { serveModels } from '../support/model-views.ts';

test.use({ viewport: { width: 1280, height: 600 } });

const MANIFEST = 'https://raw.githubusercontent.com/sirmeili/lamp/main/hardware/shade/manifest.json';

/** The Model view in the Custom section with this heading, its poster and its live model's frame. */
function sectionView(page: Page, heading: string, alt: string) {
  const section = page.getByRole('region', { name: heading, exact: true });
  const view = section.locator('.model-view');
  return { section, view, poster: view.getByRole('img', { name: alt }), live: view.locator('iframe') };
}

test('swaps a cards image for the live model once it scrolls into view', async ({ page }) => {
  const served = await serveModels(page);
  await page.goto('/projects/lamp/');
  const { view, poster, live } = sectionView(page, 'Parts', "The lamp's shade");

  await expect(view).not.toBeInViewport();
  await expect(live).toHaveCount(0);
  await expect(poster).toBeAttached();

  await view.scrollIntoViewIfNeeded();
  await expect(live).toBeVisible({ timeout: 30_000 });
  await expect(poster).not.toBeVisible();
  expect(served.requested).toContain(MANIFEST);
});

test('swaps the prose image for the live model, on the side it was on', async ({ page }) => {
  await serveModels(page);
  await page.goto('/projects/lamp/');
  const { section, view, poster, live } = sectionView(page, 'The shade', "A line drawing of the lamp's shade");

  await view.scrollIntoViewIfNeeded();
  const before = await view.boundingBox();
  await expect(live).toBeVisible({ timeout: 30_000 });
  await expect(poster).not.toBeVisible();

  const box = (await live.boundingBox())!;
  const body = (await section.locator('.custom-prose-body').boundingBox())!;
  expect(Math.abs(box.x - body.x)).toBeLessThanOrEqual(1);
  expect(box.x + box.width).toBeLessThan(body.x + body.width / 2);
  expect(await view.boundingBox()).toEqual(before);
});

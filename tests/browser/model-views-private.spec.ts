// A private repo's Model view in the browser (#122): it loads the build's
// copy of the model, served by the site itself under the Project's page,
// and never asks GitHub for anything. The model-views fixture's Vault is
// private; its Lockbox Surface's parts sit in three folders of its repo.
import { expect, test } from '@playwright/test';
import { serveModels } from '../support/model-views.ts';

test.use({ viewport: { width: 1280, height: 600 } });

const COPY = '/projects/vault/models/hardware/';

test('loads the live model from the site’s copy, with every part, and nothing from GitHub', async ({ page, baseURL }) => {
  const served = await serveModels(page);
  const loaded: { path: string; status: number }[] = [];
  page.on('response', (res) => {
    const url = new URL(res.url());
    if (url.origin === new URL(baseURL!).origin && url.pathname.startsWith(COPY)) loaded.push({ path: url.pathname, status: res.status() });
  });
  await page.goto('/projects/vault/');
  const view = page.locator('.surface-card', { has: page.getByRole('heading', { name: 'Lockbox', exact: true }) }).locator('.model-view');
  const poster = view.getByRole('img', { name: "The vault's lockbox" });
  const live = view.locator('iframe');

  await view.scrollIntoViewIfNeeded();
  await expect(live).toBeVisible({ timeout: 30_000 });
  await expect(poster).not.toBeVisible();

  expect(loaded).toEqual(
    expect.arrayContaining([
      { path: `${COPY}lockbox/manifest.json`, status: 200 },
      { path: `${COPY}lockbox/body.stl`, status: 200 },
      { path: `${COPY}lockbox/parts/lid.stl`, status: 200 },
      { path: `${COPY}shared/hinge.stl`, status: 200 },
    ]),
  );
  expect(served.requested).toEqual([]);
  await expect(view.getByRole('link', { name: 'Open in 3D ↗' })).toHaveCount(0);
});

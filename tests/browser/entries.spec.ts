import { expect, test } from '@playwright/test';

test('the timeline filters by kind, decision included, and back to all', async ({ page }) => {
  await page.goto('/entries/');
  const titles = page.locator('#timeline .row a.ttl');
  const kinds = page.getByRole('group', { name: 'Filter by kind' });
  await expect(titles).toHaveCount(7);

  await kinds.getByRole('button', { name: 'decision' }).click();
  await expect(titles.filter({ visible: true })).toHaveText(['Chose Astro for the site']);
  await expect(kinds.getByRole('button', { name: 'decision' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'October 2026' })).toBeHidden();

  await kinds.getByRole('button', { name: 'milestone' }).click();
  await expect(titles.filter({ visible: true })).toHaveText(['The spec drawer lands', 'First light on the bench']);

  await kinds.getByRole('button', { name: 'dead end' }).click();
  await expect(titles.filter({ visible: true })).toHaveText(['Building in the cloud builder']);

  await kinds.getByRole('button', { name: 'note' }).click();
  await expect(titles.filter({ visible: true })).toHaveText([
    'Browser tests run in CI',
    'What I read and watched on evals',
    'Kicking off the lab notebook',
  ]);
  await expect(page.getByRole('heading', { name: 'October 2026' })).toBeVisible();

  await kinds.getByRole('button', { name: 'all' }).click();
  await expect(titles.filter({ visible: true })).toHaveCount(7);
});

test('"All Entries →" on the front page goes to the timeline', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'All Entries →' }).click();

  await expect(page).toHaveURL('/entries/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entries');
});

test('each Recent Entries row goes to its Entry page', async ({ page }) => {
  await page.goto('/');
  const rows = page.locator('#recent-entries .row a.ttl');
  const count = await rows.count();
  expect(count).toBe(5);

  for (let i = 0; i < count; i++) {
    const title = (await rows.nth(i).textContent())!.trim();
    await rows.nth(i).click();
    await expect(page).toHaveURL(/\/entries\/[a-z0-9-]+\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await page.goBack();
  }
});

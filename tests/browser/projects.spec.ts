import { expect, test } from '@playwright/test';

test('the Projects bay’s drawer lists the Projects, each linking to its page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Projects' }).click();
  const drawer = page.getByRole('dialog', { name: 'Projects' });
  await expect(drawer).toBeInViewport();
  // Bench, then Banner (#82), the newer first.
  await expect(drawer.locator('.drawer-list li')).toHaveCount(2);
  await expect(drawer.locator('.drawer-list li')).toContainText([/Bench.*active/, /Banner.*active/]);

  await drawer.getByRole('link', { name: 'Bench' }).click();

  await expect(page).toHaveURL('/projects/bench/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bench');
});

test('the Prototypes bay’s drawer lists the Prototypes, each linking to its page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Prototypes' }).click();
  const drawer = page.getByRole('dialog', { name: 'Prototypes' });
  await expect(drawer).toBeInViewport();
  await expect(drawer.locator('.drawer-list li')).toHaveCount(1);
  await expect(drawer.locator('.drawer-list li')).toContainText('running');

  await drawer.getByRole('link', { name: 'Quick check' }).click();

  await expect(page).toHaveURL('/prototypes/quick-check/');
  await expect(page.locator('.verdict .v-word')).toHaveText('Running');
});

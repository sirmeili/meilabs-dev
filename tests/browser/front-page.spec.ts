import { expect, test } from '@playwright/test';

test('a bay opens the spec drawer, and Escape closes it and returns focus', async ({ page }) => {
  await page.goto('/');
  const bay = page.getByRole('button', { name: 'Prototypes' });
  const drawer = page.getByRole('dialog', { name: 'Prototypes' });

  await bay.click();
  await expect(drawer).toBeInViewport();
  await expect(drawer).toContainText('Quick builds that test one idea, each with a verdict.');
  await expect(page.getByRole('button', { name: 'ESC / CLOSE' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(drawer).not.toBeInViewport();
  await expect(bay).toBeFocused();
});

test('the drawer’s close button closes it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Projects' }).click();
  const drawer = page.getByRole('dialog', { name: 'Projects' });
  await expect(drawer).toBeInViewport();

  await page.getByRole('button', { name: 'ESC / CLOSE' }).click();
  await expect(drawer).not.toBeInViewport();
});

test('the theme picker switches themes and the choice survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const lightBackground = await background();

  await page.getByRole('button', { name: 'Colour theme: system' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await background()).not.toBe(lightBackground);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Colour theme: dark' })).toBeVisible();
});

test('an unknown URL shows the 404 page', async ({ page }) => {
  const response = await page.goto('/no-such-page/');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('404');
  await page.getByRole('link', { name: /Back to the front page/ }).click();
  await expect(page).toHaveURL('/');
});

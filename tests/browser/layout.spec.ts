import { expect, test, type Page } from '@playwright/test';

async function bayBoxes(page: Page) {
  const cards = page.locator('.ledger-grid > li');
  await expect(cards).toHaveCount(5);
  return Promise.all((await cards.all()).map(async (card) => (await card.boundingBox())!));
}

test('the bays sit 3 across on a desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const [a, b, c, d, e] = await bayBoxes(page);

  // First row: three side by side
  expect(b.y).toBe(a.y);
  expect(c.y).toBe(a.y);
  expect(b.x).toBeGreaterThan(a.x);
  expect(c.x).toBeGreaterThan(b.x);
  // Second row: the other two, starting under the first
  expect(d.y).toBeGreaterThan(a.y);
  expect(e.y).toBe(d.y);
  expect(d.x).toBe(a.x);
});

test('the bays stack in one column on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const boxes = await bayBoxes(page);

  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].x).toBe(boxes[0].x);
    expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y);
  }
});

test('a bay opens its drawer, and the drawer’s button goes to the Section page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Learning' }).click();
  const drawer = page.getByRole('dialog', { name: 'Learning' });
  await expect(drawer).toBeInViewport();
  await expect(drawer).toContainText('SPEC SHEET // 03');
  await expect(drawer.getByRole('link', { name: 'Agentic engineering' })).toBeVisible();

  await drawer.getByRole('link', { name: 'Open Learning page →' }).click();

  await expect(page).toHaveURL('/learning/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Learning');
});

test('the flask opens the site menu, which traps focus, closes on Escape and returns focus', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Open site menu' });
  const menu = page.getByRole('navigation', { name: 'Site menu' });

  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeInViewport();
  await expect(menu.getByRole('button', { name: 'ESC / CLOSE' })).toBeFocused();
  await expect(menu.getByRole('link', { name: 'Home' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Entries' })).toBeVisible();

  // Tab forwards and backwards past both ends: focus never leaves the menu
  const linkCount = await menu.getByRole('link').count();
  for (let i = 0; i < linkCount + 3; i++) {
    await page.keyboard.press('Tab');
    expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  for (let i = 0; i < linkCount + 3; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(menu).not.toBeInViewport();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('a link in the site menu goes to its page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open site menu' }).click();
  await page.getByRole('navigation', { name: 'Site menu' }).getByRole('link', { name: 'Skills' }).click();

  await expect(page).toHaveURL('/skills/');
});

test('the meiLabs wordmark still goes home', async ({ page }) => {
  await page.goto('/projects/');
  await page.getByRole('link', { name: 'meilabs home' }).click();

  await expect(page).toHaveURL('/');
});

test('breadcrumbs on a deeper page lead home', async ({ page }) => {
  await page.goto('/prototypes/');
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumbs).toHaveText(/meilabs\s*\/\s*Prototypes/);

  await crumbs.getByRole('link', { name: 'meilabs' }).click();
  await expect(page).toHaveURL('/');
});

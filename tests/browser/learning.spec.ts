import { expect, test } from '@playwright/test';

test('the site menu lists the Tracks and their Areas, and an Area opens its page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open site menu' }).click();
  const menu = page.getByRole('navigation', { name: 'Site menu' });
  await expect(menu).toBeInViewport();

  await expect(menu.getByRole('link', { name: 'Agentic engineering', exact: true })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Programming languages', exact: true })).toBeVisible();
  await menu.getByRole('link', { name: 'Evals', exact: true }).click();

  await expect(page).toHaveURL('/learning/agentic-engineering/evals/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Evals');
});

test('a superseded record’s note jumps to the record that replaced it', async ({ page }) => {
  await page.goto('/learning/agentic-engineering/');
  await page.locator('#lr-0001 a.superseded-by').click();

  await expect(page).toHaveURL('/learning/agentic-engineering/#lr-0003');
  await expect(page.locator('#lr-0003')).toBeInViewport();
});

test('the Lesson picker switches the Lesson shown in the viewer', async ({ page }) => {
  await page.goto('/learning/agentic-engineering/');
  const viewer = page.locator('.track-lessons .lesson-viewer');
  const picker = viewer.getByRole('navigation', { name: 'Lessons' });
  const lesson = viewer.frameLocator('iframe');

  await expect(lesson.locator('body')).toContainText('LESSON-ONE-BODY');
  await expect(picker.getByRole('link', { name: 'Red, then green' })).toHaveAttribute('aria-current', 'true');

  await picker.getByRole('link', { name: 'What an eval scores' }).click();

  await expect(page).toHaveURL('/learning/agentic-engineering/');
  await expect(lesson.locator('body')).toContainText('LESSON-TWO-BODY');
  await expect(viewer.locator('.lesson-meta')).toHaveText('What an eval scores · Evals');
  await expect(picker.getByRole('link', { name: 'What an eval scores' })).toHaveAttribute('aria-current', 'true');
  await expect(picker.getByRole('link', { name: 'Red, then green' })).not.toHaveAttribute('aria-current', 'true');
});

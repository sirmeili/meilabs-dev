import { expect, test } from '@playwright/test';

test('a Skill page keeps its SKILL.md collapsed until the Visitor expands it', async ({ page }) => {
  await page.goto('/skills/red-check/');
  const heading = page.getByRole('heading', { name: 'Red check' });
  await expect(heading).toBeHidden();

  await page.getByText('Show SKILL.md').click();

  await expect(heading).toBeVisible();
  await expect(page.getByText('Find the new tests.')).toBeVisible();
});

// Browser-test helper for Cut-outs (#115, #116), shared by the Project page's
// specs and Model views' (#125): a Cut-out has no box, so the page shows
// through; any other screenshot keeps its border and fill.
import { expect, type Locator, type Page } from '@playwright/test';

/** An element's border width, background colour and fitting. */
export const boxing = (shot: Locator) =>
  shot.evaluate((el) => {
    const style = getComputedStyle(el);
    return { border: style.borderTopWidth, background: style.backgroundColor, fit: style.objectFit };
  });

export interface CutOutChecks {
  /** Whether the Cut-out is an image fitted in its space (default true); a live model fills its space as it is. */
  fitted?: boolean;
  /** More checks to make in each theme, after the Cut-out's. */
  inEachTheme?: (theme: 'light' | 'dark') => Promise<void>;
}

/**
 * Checks, in the light theme (the page loaded with a light system theme) and
 * then the dark, that the Cut-out has no border, no background and is fitted
 * in its space, and that the other screenshot keeps its border and fill.
 * Returns the other screenshot's fitting, per theme.
 */
export async function expectCutOutInBothThemes(page: Page, cutOut: Locator, boxed: Locator, checks: CutOutChecks = {}): Promise<string[]> {
  const { fitted = true, inEachTheme } = checks;
  const fits: string[] = [];
  for (const theme of ['light', 'dark'] as const) {
    if (theme === 'dark') {
      await page.getByRole('button', { name: 'Colour theme: system' }).click();
      await page.getByRole('menuitemradio', { name: 'Dark' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }

    const look = await boxing(cutOut);
    expect({ border: look.border, background: look.background }, theme).toEqual({ border: '0px', background: 'rgba(0, 0, 0, 0)' });
    if (fitted) expect(look.fit, theme).toBe('contain');
    const other = await boxing(boxed);
    expect(other.border, theme).toBe('1px');
    expect(other.background, theme).not.toBe('rgba(0, 0, 0, 0)');
    fits.push(other.fit);
    await inEachTheme?.(theme);
  }
  return fits;
}

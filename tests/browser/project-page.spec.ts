// The Project page in the browser (#62): the Sketch figure's theme and motion,
// the page's fit at phone width, and how Surface screenshots fit their cards
// (#60). The site fixture's Bench has a Sketch and two Surfaces.
import { expect, test, type Page } from '@playwright/test';

const figure = (page: Page) => page.locator('.project-hero .sketch-figure');

/** Where the wipe is, as a fraction of the frame's width. */
async function wipeAt(page: Page): Promise<number> {
  const frame = (await figure(page).locator('.sketch-frame').boundingBox())!;
  const line = (await figure(page).locator('.sketch-wipe-line').boundingBox())!;
  return (line.x - frame.x) / frame.width;
}

const inkStroke = (page: Page) =>
  figure(page).locator('.sketch-ink svg rect').first().evaluate((el) => getComputedStyle(el).stroke);
const frameBackground = (page: Page) =>
  figure(page).locator('.sketch-frame').evaluate((el) => getComputedStyle(el).backgroundColor);

test('the Sketch’s ink follows the theme toggle, in light and dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/projects/bench/');
  const lightInk = await inkStroke(page);
  expect(lightInk).not.toBe(await frameBackground(page));

  await page.getByRole('button', { name: 'Colour theme: system' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const darkInk = await inkStroke(page);
  expect(darkInk).not.toBe(lightInk);
  expect(darkInk).not.toBe(await frameBackground(page));

  await page.getByRole('button', { name: 'Colour theme: dark' }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await inkStroke(page)).toBe(lightInk);
});

test('moving the slider moves the wipe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/bench/');
  const slider = page.getByRole('slider', { name: 'Sketch to screenshots' });

  await slider.fill('20');
  await expect.poll(() => wipeAt(page)).toBeCloseTo(0.2, 1);

  await slider.fill('90');
  await expect.poll(() => wipeAt(page)).toBeCloseTo(0.9, 1);
});

test('the wipe sweeps in from the Sketch, and Replay runs it again', async ({ page }) => {
  await page.goto('/projects/bench/');
  expect(await wipeAt(page)).toBeLessThan(0.05);
  await expect.poll(() => wipeAt(page), { timeout: 8000 }).toBeCloseTo(0.66, 1);

  await page.getByRole('button', { name: 'Replay' }).click();
  expect(await wipeAt(page)).toBeLessThan(0.05);
});

test('with reduced motion, the figure loads at its resting state', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/bench/');

  expect(await wipeAt(page)).toBeCloseTo(0.66, 1);
  await expect(page.getByRole('slider', { name: 'Sketch to screenshots' })).toHaveValue('66');
  expect(await figure(page).locator('.sketch-ink svg rect').first().evaluate((el) => getComputedStyle(el).strokeDashoffset)).toBe('0px');
});

test('the Project page has no horizontal scroll at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/bench/');
  await expect(figure(page)).toBeVisible();

  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test('a phone-shaped Surface screenshot stays short beside its text; a wide one fills its column', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/bench/');
  const shot = (alt: string) => page.getByRole('img', { name: alt, exact: true }).and(page.locator('.surface-shot'));
  await shot("The bench's phone app").scrollIntoViewIfNeeded();
  await shot("The bench's dashboard").scrollIntoViewIfNeeded();

  /** .surface-shot's max-height, 32rem, in pixels at the default font size. */
  const MAX_SHOT_HEIGHT = 32 * 16;
  /** bench/phone.png is 390 × 845. */
  const PHONE_ASPECT = 845 / 390;
  const phone = (await shot("The bench's phone app").boundingBox())!;
  expect(phone.height).toBeGreaterThan(0);
  expect(phone.height).toBeLessThanOrEqual(MAX_SHOT_HEIGHT);
  expect(phone.height / phone.width).toBeCloseTo(PHONE_ASPECT, 1);

  const wide = (await shot("The bench's dashboard").boundingBox())!;
  const card = (await page.locator('.surface-card').filter({ has: shot("The bench's dashboard") }).boundingBox())!;
  expect(wide.width).toBeGreaterThan(card.width / 2);
});

test('left of the wipe, the Sketch is hidden, even where no screenshot covers it (#60)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/bench/');
  const slider = page.getByRole('slider', { name: 'Sketch to screenshots' });
  const ink = figure(page).locator('.sketch-ink');
  /** A capture of a strip across the fixture's scanner outline's top edge (x 650–950, y 94–114 of 1000 × 520), outside every screenshot's box. */
  const scannerEdge = async () => {
    await figure(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    // Let the filtered Sketch repaint after the wipe or its visibility changes.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const frame = (await figure(page).locator('.sketch-frame').boundingBox())!;
    const x = frame.x + (frame.width * 650) / 1000;
    const y = frame.y + (frame.height * 94) / 520;
    return page.screenshot({ clip: { x, y, width: (frame.width * 300) / 1000, height: (frame.height * 20) / 520 } });
  };
  /** The same capture with the Sketch's ink taken away. */
  const withoutInk = async () => {
    await ink.evaluate((el) => (el.style.visibility = 'hidden'));
    const shot = await scannerEdge();
    await ink.evaluate((el) => (el.style.visibility = ''));
    return shot;
  };

  await slider.fill('20');
  expect((await scannerEdge()).equals(await withoutInk())).toBe(false);

  await slider.fill('100');
  expect((await scannerEdge()).equals(await withoutInk())).toBe(true);
});

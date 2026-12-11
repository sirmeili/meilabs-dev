// Turning a Model view by touch and by mouse (#124). On a phone a loaded
// Model view doesn't trap scrolling: one-finger drags over it scroll the page
// until the Visitor taps it, and a "tap to turn" cue says it can be turned.
// After a tap, drags turn the model, until a tap outside it lets go. With a
// mouse, dragging turns it straight away and there's no cue.
//
// The model-views fixture's Turntable has a Model view on its Case Surface;
// its model is served from the fixture repo (tests/support/model-views.ts).
// Drags are real input: touches through the Chrome DevTools Protocol (so the
// browser scrolls the page or hands them to the viewer as it would on a
// phone), and the mouse through Playwright. "The model turned" means the live
// view's pixels changed.
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { serveModels } from '../support/model-views.ts';

/** The Case Surface's Model view, its live model's frame and its cue. */
function caseView(page: Page) {
  const view = page.locator('.surface-card', { has: page.getByRole('heading', { name: 'Case', exact: true }) }).locator('.model-view');
  return { view, live: view.locator('iframe'), cue: view.getByRole('button', { name: /tap to turn/i }) };
}

/** Opens the Turntable and scrolls its Case Model view in until the model has loaded. */
async function liveCaseView(page: Page) {
  await serveModels(page);
  await page.goto('/projects/turntable/');
  const parts = caseView(page);
  await parts.view.scrollIntoViewIfNeeded();
  await expect(parts.live).toBeVisible({ timeout: 30_000 });
  // Put the view in the middle of the screen, so there's page to scroll both ways.
  await parts.view.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  return parts;
}

/** The middle of an element, in the page's viewport. */
async function middle(target: Locator) {
  const box = (await target.boundingBox())!;
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

/** A one-finger drag upwards from the middle of `target`, as a real touch. */
async function touchDrag(cdp: CDPSession, target: Locator, dy = 120) {
  const { x, y } = await middle(target);
  const steps = 8;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (i * 60) / steps, y: y - (i * dy) / steps }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await target.page().waitForTimeout(400);
}

/** The live view's pixels, to tell whether the model turned. */
const pixels = (live: Locator) => live.screenshot({ animations: 'disabled' });

test.describe('on a phone', () => {
  test.use({ viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true });

  test('drags over the model scroll the page until it is tapped, with a "tap to turn" cue', async ({ page }) => {
    const { view, live, cue } = await liveCaseView(page);
    const cdp = await page.context().newCDPSession(page);

    const before = await pixels(live);
    const scrolled = await page.evaluate(() => window.scrollY);
    await touchDrag(cdp, view);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled + 40);
    await view.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    expect(await pixels(live)).toEqual(before);
    await expect(cue).toBeVisible();
  });

  test('after a tap, drags turn the model and not the page, until a tap outside lets go', async ({ page }) => {
    const { view, live, cue } = await liveCaseView(page);
    const cdp = await page.context().newCDPSession(page);

    await cue.tap();
    await expect(cue).not.toBeVisible();
    const before = await pixels(live);
    const scrolled = await page.evaluate(() => window.scrollY);
    await touchDrag(cdp, view);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    expect(await pixels(live)).not.toEqual(before);

    await page.getByRole('heading', { name: 'Case', exact: true }).tap();
    await expect(cue).toBeVisible();
    await touchDrag(cdp, view);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled + 40);
  });
});

test.describe('with a mouse', () => {
  test.use({ viewport: { width: 1280, height: 600 } });

  test('dragging turns the model straight away, with no cue', async ({ page }) => {
    const { view, live, cue } = await liveCaseView(page);
    await expect(cue).toHaveCount(0);

    const before = await pixels(live);
    const { x, y } = await middle(view);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 150, y + 20, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    expect(await pixels(live)).not.toEqual(before);
  });
});

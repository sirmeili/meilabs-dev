// A Model view's look (#125): the live model takes on its poster's look, and
// the swap doesn't move or resize anything. The model-views fixture's
// Turntable has two Model views of its case: "Case" with a boxed poster and
// "Case, drawn" with a Cut-out. A Cut-out's live model has no box of the
// page's own (the viewer still paints its stage inside its frame, until 3D
// Mockup Viewer has a transparent stage); a boxed one sits in the poster's box.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { serveModels } from '../support/model-views.ts';
import { expectCutOutInBothThemes } from '../support/cutout.ts';

test.use({ viewport: { width: 1280, height: 600 } });
test.setTimeout(60_000);

/** A Surface's Model view: the view, its poster and its live model's layer. */
function modelView(page: Page, surface: string, alt: string) {
  const view = page.locator('.surface-card', { has: page.getByRole('heading', { name: surface, exact: true }) }).locator('.model-view');
  return { view, poster: view.getByAltText(alt, { exact: true }), live: view.locator('.model-live'), frame: view.locator('iframe') };
}

const boxed = (page: Page) => modelView(page, 'Case', "The turntable's case");
const cutOut = (page: Page) => modelView(page, 'Case, drawn', "A line drawing of the turntable's case");

/** An element's box as drawn: border width and colour, and fill. */
const drawn = (el: Locator) =>
  el.evaluate((node) => {
    const style = getComputedStyle(node);
    return { border: style.borderTopWidth, borderStyle: style.borderTopStyle, borderColor: style.borderTopColor, background: style.backgroundColor };
  });

test("a Cut-out's live model has no box and a boxed one sits in its poster's box, in light and dark", async ({ page }) => {
  await serveModels(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/projects/turntable/');
  for (const { view, frame } of [boxed(page), cutOut(page)]) {
    await view.scrollIntoViewIfNeeded();
    await expect(frame).toBeVisible({ timeout: 30_000 });
  }

  const box = boxed(page);
  const cut = cutOut(page);
  await expectCutOutInBothThemes(page, cut.live, box.live, {
    fitted: false,
    inEachTheme: async (theme) => {
      expect(await drawn(box.live), theme).toEqual(await drawn(box.poster));
      for (const host of [cut.view, cut.view.locator('.model-stage')]) {
        expect(await drawn(host), theme).toMatchObject({ border: '0px', background: 'rgba(0, 0, 0, 0)' });
      }
    },
  });
});

for (const [look, which] of [['boxed', boxed], ['Cut-out', cutOut]] as const) {
  test(`a ${look} Model view is the same size and place before and after the swap`, async ({ page }) => {
    await serveModels(page);
    await page.goto('/projects/turntable/');
    const { view, poster, live, frame } = which(page);

    await view.scrollIntoViewIfNeeded();
    await expect(poster).toBeVisible();
    const viewBefore = (await view.boundingBox())!;
    const posterBox = (await poster.boundingBox())!;

    await expect(frame).toBeVisible({ timeout: 30_000 });
    expect(await view.boundingBox()).toEqual(viewBefore);
    expect(await live.boundingBox()).toEqual(posterBox);
  });
}

/** The live viewer's stage colour (its gradient's centre), as the viewer page paints it now. */
const stageColour = (frame: Locator) =>
  frame.contentFrame().locator('html').evaluate((html) => getComputedStyle(html).getPropertyValue('--stage-a').trim());

/** The vendored viewer's --stage-a in each theme (public/vendor/3d-mockup-viewer/0.3.0/openscad/viewer.html). */
const STAGE = { light: '#e6eae9', dark: '#20272a' };

test('a live model follows the Visitor’s theme: the picker, then the system’s', async ({ page }) => {
  await serveModels(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/projects/turntable/');
  const { view, frame } = cutOut(page);
  await view.scrollIntoViewIfNeeded();
  await expect(frame).toBeVisible({ timeout: 30_000 });
  expect(await stageColour(frame)).toBe(STAGE.light);

  await page.getByRole('button', { name: 'Colour theme: system' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect.poll(() => stageColour(frame)).toBe(STAGE.dark);

  await page.getByRole('button', { name: /Colour theme: dark/i }).click();
  await page.getByRole('menuitemradio', { name: 'System' }).click();
  await expect.poll(() => stageColour(frame)).toBe(STAGE.light);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => stageColour(frame)).toBe(STAGE.dark);
});

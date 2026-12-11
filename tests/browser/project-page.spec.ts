// The Project page in the browser (#62): the Sketch figure's theme and motion,
// the page's fit at phone width, and how Surface screenshots fit their cards
// (#60), and how the Wordmark sits in the hero (#82). The site fixture's Bench
// has a Sketch and Surfaces, each with a Cut-out; its Banner has a Wordmark.
import { expect, test, type Locator, type Page } from '@playwright/test';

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

// Cut-outs (#115, #116). The site fixture's Bench has a Cut-out on its Sketch
// and on its Reader Surface, beside a screenshot with its border and fill.

/** A screenshot's border width, background colour and fitting. */
const boxing = (shot: Locator) =>
  shot.evaluate((el) => {
    const style = getComputedStyle(el);
    return { border: style.borderTopWidth, background: style.backgroundColor, fit: style.objectFit };
  });

/**
 * Checks, in the light theme (the page loaded with a light system theme) and
 * then the dark, that the Cut-out has no border, no background and is fitted
 * in its space, and that the other screenshot keeps its border and fill.
 * Returns the other screenshot's fitting, per theme.
 */
async function expectCutOutInBothThemes(page: Page, cutOut: Locator, boxed: Locator): Promise<string[]> {
  const fits: string[] = [];
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await page.getByRole('button', { name: 'Colour theme: system' }).click();
      await page.getByRole('menuitemradio', { name: 'Dark' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }

    expect(await boxing(cutOut), theme).toEqual({ border: '0px', background: 'rgba(0, 0, 0, 0)', fit: 'contain' });
    const other = await boxing(boxed);
    expect(other.border, theme).toBe('1px');
    expect(other.background, theme).not.toBe('rgba(0, 0, 0, 0)');
    fits.push(other.fit);
  }
  return fits;
}

test('a Cut-out on the Sketch has no border and no background and is fitted in its box, in light and dark; another screenshot keeps its border and fill (#115)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/projects/bench/');
  const shot = (alt: string) => figure(page).getByRole('img', { name: alt, exact: true });

  const fits = await expectCutOutInBothThemes(page, shot("A line drawing of the bench's reader"), shot("The bench's dashboard"));
  expect(fits).toEqual(['cover', 'cover']);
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

test('a Surface with a wide screenshot spans the row, its screenshot beside its text; ones with tall screenshots share a row (#60)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/bench/');
  const card = (name: string) => page.locator('.surface-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
  const box = async (name: string) => (await card(name).boundingBox())!;
  const list = (await page.locator('.surface-cards').boundingBox())!;

  const wide = await box('Dashboard');
  expect(wide.width).toBeCloseTo(list.width, 0);
  const text = (await card('Dashboard').locator('.surface-text').boundingBox())!;
  const shot = (await card('Dashboard').locator('.surface-shot').boundingBox())!;
  expect(shot.x).toBeGreaterThanOrEqual(text.x + text.width);
  expect(shot.width).toBeGreaterThan(text.width);

  const phone = await box('Phone app');
  const wall = await box('Wall unit');
  expect(phone.y).toBeCloseTo(wall.y, 0);
  expect(wall.x).toBeGreaterThan(phone.x + phone.width - 1);
  const phoneText = (await card('Phone app').locator('.surface-text').boundingBox())!;
  const phoneShot = (await card('Phone app').locator('.surface-shot').boundingBox())!;
  expect(phoneShot.y).toBeGreaterThanOrEqual(phoneText.y + phoneText.height);
});

test('a Surface with a tall screenshot and a spec sheet shows the screenshot beside the sheet (#60)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/bench/');
  const wall = page.locator('.surface-card').filter({ has: page.getByRole('heading', { name: 'Wall unit', exact: true }) });
  await wall.scrollIntoViewIfNeeded();

  const spec = (await wall.locator('.surface-spec').boundingBox())!;
  const shot = (await wall.getByRole('img', { name: "The bench's wall unit", exact: true }).boundingBox())!;
  expect(shot.x).toBeGreaterThanOrEqual(spec.x + spec.width);
  expect(shot.y).toBeLessThan(spec.y + spec.height);
});

test('a Cut-out Surface screenshot has no border and no background and is fitted in its space, in light and dark; another with no frame keeps its border and fill (#116)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/projects/bench/');
  const shot = (name: string, alt: string) =>
    page
      .locator('.surface-card')
      .filter({ has: page.getByRole('heading', { name, exact: true }) })
      .getByRole('img', { name: alt, exact: true });

  await expectCutOutInBothThemes(page, shot('Reader', "A line drawing of the bench's reader"), shot('Dashboard', "The bench's dashboard"));
});

// The Wordmark (#82). The site fixture's Banner has a wide one: a ring and a
// block in a fixed brand red, and a block in currentColor.
const wordmark = (page: Page) => page.locator('.project-hero h1 svg');
const wordmarkFill = (page: Page, part: string) => wordmark(page).locator(part).evaluate((el) => getComputedStyle(el).fill);
/** banner/wordmark.svg's viewBox is 1200 × 100. */
const BANNER_ASPECT = 12;

test('the Wordmark is the hero’s heading, named for the Project', async ({ page }) => {
  await page.goto('/projects/banner/');

  const heading = page.getByRole('heading', { level: 1, name: 'Banner', exact: true });
  await expect(heading).toBeVisible();
  // It's named by the Wordmark itself, not by plain text beside it.
  await expect(heading.getByRole('img', { name: 'Banner', exact: true })).toBeVisible();
  await expect(heading).toHaveText('');
});

test('the Wordmark is as tall as a plain title, and as wide as its proportions say', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/bench/');
  const plain = (await page.locator('.project-hero h1').boundingBox())!;

  await page.goto('/projects/banner/');
  const box = (await wordmark(page).boundingBox())!;
  expect(box.height).toBeCloseTo(plain.height, 0);
  expect(box.width / box.height).toBeCloseTo(BANNER_ASPECT, 1);
});

test('at phone width a wide Wordmark shrinks to fit its column, in proportion, with no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/banner/');
  const box = (await wordmark(page).boundingBox())!;
  const column = (await page.locator('.project-hero .hero-text').boundingBox())!;

  expect(box.width).toBeLessThanOrEqual(column.width + 0.5);
  expect(box.width / box.height).toBeCloseTo(BANNER_ASPECT, 1);
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test('the Wordmark’s currentColor follows the theme toggle, and its brand colour stays', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/projects/banner/');
  const lightInk = await wordmarkFill(page, '.mark-ink');
  const brand = await wordmarkFill(page, '.mark-brand');

  await page.getByRole('button', { name: 'Colour theme: system' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // The page's text colour fades to the new theme's, and the Wordmark's currentColor with it.
  await expect.poll(() => wordmarkFill(page, '.mark-ink')).not.toBe(lightInk);
  expect(await wordmarkFill(page, '.mark-brand')).toBe(brand);
});

// Custom sections (#98). The site fixture's Bench has one cards section.
const customSection = (page: Page) => page.getByRole('region', { name: 'Made on the bench' });
const customCards = (page: Page) => customSection(page).locator('.custom-card');

test('a cards Custom section shows its cards side by side on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/bench/');
  await expect(customCards(page)).toHaveCount(3);

  const tops = await customCards(page).evaluateAll((cards) => cards.map((c) => c.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
});

test('at phone width a cards Custom section’s cards stack and fit, with no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/bench/');
  await expect(customSection(page)).toBeVisible();

  const section = (await customSection(page).boundingBox())!;
  const cards = await customCards(page).evaluateAll((els) =>
    els.map((c) => ({ left: c.getBoundingClientRect().left, right: c.getBoundingClientRect().right, top: c.getBoundingClientRect().top, overflow: c.scrollWidth - c.clientWidth })),
  );
  for (const card of cards) {
    expect(card.left).toBeGreaterThanOrEqual(section.x - 0.5);
    expect(card.right).toBeLessThanOrEqual(section.x + section.width + 0.5);
    expect(card.overflow).toBeLessThanOrEqual(0);
  }
  expect(new Set(cards.map((c) => c.top)).size).toBe(cards.length);
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test('a cards Custom section follows the theme toggle, its text readable on its cards in light and dark', async ({ page }) => {
  const colours = () =>
    customCards(page).first().evaluate((card) => ({
      card: getComputedStyle(card).backgroundColor,
      text: getComputedStyle(card.querySelector('.custom-text')!).color,
    }));
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/projects/bench/');
  const light = await colours();
  expect(light.text).not.toBe(light.card);

  await page.getByRole('button', { name: 'Colour theme: system' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await expect.poll(async () => (await colours()).card).not.toBe(light.card);
  const dark = await colours();
  expect(dark.text).not.toBe(dark.card);
  expect(dark.text).not.toBe(light.text);
  await expect(customSection(page).getByRole('img', { name: 'The walnut box on the bench' })).toBeVisible();
});

const proseSection = (page: Page, heading: string) => page.getByRole('region', { name: heading });

/** A prose section's box, its image's box, and the boxes of its paragraphs' lines. */
const proseBoxes = (page: Page, heading: string) =>
  proseSection(page, heading)
    .locator('.custom-prose-body')
    .evaluate((prose) => {
      const box = (r: DOMRect) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width });
      const lines = [...prose.querySelectorAll('.custom-text')].flatMap((p) => {
        const range = document.createRange();
        range.selectNodeContents(p);
        return [...range.getClientRects()].map(box);
      });
      return { prose: box(prose.getBoundingClientRect()), image: box(prose.querySelector('.custom-image')!.getBoundingClientRect()), lines };
    });

for (const [heading, side] of [
  ['How the bench began', 'right'],
  ['Where it stands now', 'left'],
] as const) {
  test(`a prose Custom section’s image sits on the ${side} beside its text on a wide screen`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/projects/bench/');
    await expect(proseSection(page, heading)).toBeVisible();

    const { prose, image, lines } = await proseBoxes(page, heading);
    if (side === 'right') {
      expect(Math.abs(image.right - prose.right)).toBeLessThanOrEqual(1);
      expect(image.left).toBeGreaterThan(prose.left + prose.width / 2);
    } else {
      expect(Math.abs(image.left - prose.left)).toBeLessThanOrEqual(1);
      expect(image.right).toBeLessThan(prose.left + prose.width / 2);
    }
    const beside = lines.filter((line) => line.top < image.bottom);
    expect(beside.length).toBeGreaterThan(0);
    for (const line of beside) {
      if (side === 'right') expect(line.right).toBeLessThanOrEqual(image.left);
      else expect(line.left).toBeGreaterThanOrEqual(image.right);
    }
  });
}

test('a prose Custom section’s heading row runs as wide as every other section’s, its text kept to a reading width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/bench/');
  const width = (heading: string, selector: string) =>
    page.getByRole('region', { name: heading }).locator(selector).first().evaluate((el) => el.getBoundingClientRect().width);

  const cardsHead = await width('Made on the bench', '.section-head');
  for (const heading of ['How the bench began', 'Where it stands now']) {
    expect(Math.abs((await width(heading, '.section-head')) - cardsHead)).toBeLessThanOrEqual(1);
    expect(await width(heading, '.custom-prose-body')).toBeLessThan(cardsHead);
  }
});

test('at phone width a prose Custom section’s image stacks full-width above its text, with no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/bench/');

  for (const heading of ['How the bench began', 'Where it stands now']) {
    await expect(proseSection(page, heading)).toBeVisible();
    const { prose, image, lines } = await proseBoxes(page, heading);
    expect(Math.abs(image.width - prose.width)).toBeLessThanOrEqual(1);
    for (const line of lines) expect(line.top).toBeGreaterThanOrEqual(image.bottom);
  }
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

// Grid and prose Custom sections follow the theme toggle, like cards (#100, #101).
for (const [layout, heading, textSelector] of [
  ['grid', 'Parts on the bench', '.log-name'],
  ['prose', 'How the bench began', '.custom-text'],
] as const) {
  test(`a ${layout} Custom section follows the theme toggle, its text readable on its background in light and dark`, async ({ page }) => {
    const section = page.getByRole('region', { name: heading });
    const colours = () =>
      section.locator(textSelector).first().evaluate((text) => {
        // The colour behind the text: the nearest ancestor's that isn't transparent.
        let el: Element | null = text;
        let background = 'rgba(0, 0, 0, 0)';
        while (el && background === 'rgba(0, 0, 0, 0)') {
          background = getComputedStyle(el).backgroundColor;
          el = el.parentElement;
        }
        return { background, text: getComputedStyle(text).color };
      });
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await page.goto('/projects/bench/');
    await expect(section).toBeVisible();
    const light = await colours();
    expect(light.text).not.toBe(light.background);

    await page.getByRole('button', { name: 'Colour theme: system' }).click();
    await page.getByRole('menuitemradio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await expect.poll(async () => (await colours()).background).not.toBe(light.background);
    const dark = await colours();
    expect(dark.text).not.toBe(dark.background);
    expect(dark.text).not.toBe(light.text);
  });
}

// The site fixture's Bench also has a grid Custom section (#100).
const gridSection = (page: Page) => page.getByRole('region', { name: 'Parts on the bench' });

test('at phone width a grid Custom section’s rows fit, each value beside its name, with no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/bench/');
  await expect(gridSection(page).locator('.log-row')).toHaveCount(3);

  const section = (await gridSection(page).boundingBox())!;
  const rows = await gridSection(page).locator('.log-row').evaluateAll((els) =>
    els.map((row) => {
      const box = (el: Element) => el.getBoundingClientRect();
      const name = box(row.querySelector('.log-name')!);
      const value = box(row.querySelector('.log-state')!);
      return {
        left: box(row).left,
        right: box(row).right,
        overflow: row.scrollWidth - row.clientWidth,
        nameRight: name.right,
        nameWidth: name.width,
        valueLeft: value.left,
        valueRight: value.right,
        valueWidth: value.width,
      };
    }),
  );
  for (const row of rows) {
    expect(row.left).toBeGreaterThanOrEqual(section.x - 0.5);
    expect(row.right).toBeLessThanOrEqual(section.x + section.width + 0.5);
    expect(row.overflow).toBeLessThanOrEqual(0);
    expect(row.valueLeft).toBeGreaterThan(row.nameRight);
    expect(row.valueRight).toBeLessThanOrEqual(row.right);
    expect(row.valueWidth).toBeLessThanOrEqual((row.right - row.left) / 2);
  }
  // A short value keeps to its own width, leaving the row to the name.
  expect(rows[0].nameWidth).toBeGreaterThan(rows[0].valueWidth * 2);
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

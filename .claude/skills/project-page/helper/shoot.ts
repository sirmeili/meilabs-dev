// The shoot helper: screenshots of a page in each theme and width, for
// `/project-page`'s approval step (the built Project page), and for
// screenshots of a running Project, design-file renders, the Sketch figure
// and Wordmark candidates.
//
//   node .claude/skills/project-page/helper/shoot.ts <url> --out <dir>
//     [--name shot] [--theme dark,light] [--width 1280,390] [--scale 1]
//     [--selector <css>] [--full-page] [--wipe <0-100>]
//
// Writes <out>/<name>-<theme>-<width>.png for every theme and width, and
// prints the files' paths as a JSON list. A width of 480 or less is shot as a
// phone (844 high, touch); a wider one 900 high, as the site's
// browser tests do. --scale is the device pixel ratio: at 2 a 390-wide phone
// shot is 780 pixels wide, as RollCall's screenshots are. --selector shoots
// only the first element it matches (one screen of a design file, a rendered
// terminal), and fails when nothing matches. --full-page shoots the whole
// page, not just the window. --wipe drags the Sketch figure's slider
// ("Sketch to screenshots") to that percent before each shot: 0 is fully
// sketched, 100 all screenshots; without it the figure is at rest. It fails
// when the page has no Sketch figure.
//
// The theme is set the way the site's toggle sets it: localStorage
// `meilabs-theme` is written before the page's own scripts run, so its
// pre-paint script sets `data-theme` and no colour transition plays. The
// device's colour scheme is set to match. Motion is reduced, so the Sketch
// figure loads at rest. Each shot waits for the page's load, its fonts and
// two frames.
//
// Uses the Chromium that @playwright/test has installed. Exit 1 on a bad
// argument or a page that fails to load.
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const THEMES = ['dark', 'light'] as const;
type Theme = (typeof THEMES)[number];

/** The site's localStorage key for the toggle's choice (src/scripts/theme-picker.ts). */
const THEME_KEY = 'meilabs-theme';
const PHONE_MAX_WIDTH = 480;
/** The Sketch figure's slider, as src/components/project-page/Sketch.astro names it. */
const SKETCH_SLIDER = 'Sketch to screenshots';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** A failure once the browser is open: thrown, so the browser is closed before the helper exits. */
class ShotFailure extends Error {}
const failShot = (message: string): never => {
  throw new ShotFailure(message);
};

const list = (value: string) => value.split(',').map((v) => v.trim()).filter(Boolean);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    name: { type: 'string', default: 'shot' },
    theme: { type: 'string', default: THEMES.join(',') },
    width: { type: 'string', default: '1280,390' },
    scale: { type: 'string', default: '1' },
    selector: { type: 'string' },
    'full-page': { type: 'boolean', default: false },
    wipe: { type: 'string' },
  },
});
const usage = 'usage: shoot.ts <url> --out <dir> [--name shot] [--theme dark,light] [--width 1280,390] [--scale 1] [--selector <css>] [--full-page] [--wipe <0-100>]';
const url = positionals[0];
if (!url || positionals.length > 1 || !values.out) fail(usage);
if (!/^(https?|file):/.test(url)) fail(`not a URL: ${url}`);
if (!/^[\w-][\w.-]*$/.test(values.name)) fail(`--name must be a plain file name: ${values.name}`);

const themes = list(values.theme);
for (const theme of themes) if (!(THEMES as readonly string[]).includes(theme)) fail(`unknown theme ${theme}: use ${THEMES.join(' or ')}`);
const widths = list(values.width).map(Number);
if (widths.length === 0 || widths.some((w) => !Number.isInteger(w) || w <= 0)) fail(`--width must be whole numbers of pixels: ${values.width}`);
const scale = Number(values.scale);
if (!(scale > 0)) fail(`--scale must be a positive number: ${values.scale}`);
const wipe = values.wipe;
if (wipe !== undefined && !(/^\d+$/.test(wipe) && Number(wipe) <= 100)) fail(`--wipe must be a whole number from 0 to 100: ${wipe}`);

const out = path.resolve(values.out);
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const written: string[] = [];
let failure: string | undefined;
try {
  for (const theme of themes as Theme[]) {
    for (const width of widths) {
      const phone = width <= PHONE_MAX_WIDTH;
      const context = await browser.newContext({
        viewport: { width, height: phone ? 844 : 900 },
        isMobile: phone,
        deviceScaleFactor: scale,
        hasTouch: phone,
        colorScheme: theme,
        reducedMotion: 'reduce',
      });
      await context.addInitScript(
        ([key, value]) => {
          try {
            localStorage.setItem(key, value);
          } catch {
            // A page with no storage (about:blank, some file URLs) just follows the colour scheme.
          }
        },
        [THEME_KEY, theme],
      );
      const page = await context.newPage();
      const response = await page.goto(url, { waitUntil: 'load' }).catch((e: Error) => failShot(`couldn't load ${url}: ${e.message}`));
      if (response && !response.ok()) failShot(`couldn't load ${url}: ${response.status()}`);
      if (wipe !== undefined) {
        const slider = page.getByRole('slider', { name: SKETCH_SLIDER }).first();
        if ((await slider.count()) === 0) failShot(`no Sketch figure on the page to drag to --wipe ${wipe}: ${url}`);
        await slider.fill(String(Number(wipe)));
      }
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const file = path.join(out, `${values.name}-${theme}-${width}.png`);
      if (values.selector) {
        const element = await page.$(values.selector).catch((e: Error) => failShot(`bad --selector ${values.selector}: ${e.message}`));
        if (!element) failShot(`nothing on the page matches ${values.selector}: ${url}`);
        await element.screenshot({ path: file });
      } else {
        await page.screenshot({ path: file, fullPage: values['full-page'] });
      }
      written.push(file);
      await context.close();
    }
  }
} catch (e) {
  if (!(e instanceof ShotFailure)) throw e;
  failure = e.message;
} finally {
  await browser.close();
}
if (failure !== undefined) fail(failure);

console.log(JSON.stringify(written, null, 2));

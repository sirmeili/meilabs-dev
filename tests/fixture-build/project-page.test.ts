// The Project page (#62): sections written in the Stub's `page:` block, worked
// out from the repo, or absent. The hero is #63.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string) {
  return (await buildFixture('project-pages')).page(sitePath);
}

/** The hero's buttons, as [label, href]. */
const heroLinks = (doc: Document) =>
  [...doc.querySelectorAll('.project-hero .hero-links a')].map((a) => [text(a), a.getAttribute('href')]);

describe('a Project page’s hero', () => {
  it('shows the kicker, name and tagline from the Stub’s page: block, with emphasis', async () => {
    const doc = await page('/projects/rollcall/');
    const hero = doc.querySelector('.project-hero');

    expect(text(hero?.querySelector('.page-kicker'))).toBe('Club tools');
    expect(text(hero?.querySelector('h1'))).toBe('RollCall');
    expect(text(hero?.querySelector('.hero-tagline'))).toBe('Check in with a badge, not a clipboard.');
    expect(text(hero?.querySelector('.hero-tagline em'))).toBe('badge');
  });

  it('shows the part chips, each with its state', async () => {
    const doc = await page('/projects/rollcall/');
    const chips = [...doc.querySelectorAll('.project-hero .part-chips li')].map((li) => [
      text(li.querySelector('.chip-name')),
      text(li.querySelector('.chip-state')),
    ]);

    expect(chips).toEqual([
      ['server', 'Built'],
      ['scanner hw', 'In progress'],
      ['phone app', 'Planned'],
    ]);
  });

  it('has a button to the repo, then one per extra link', async () => {
    expect(heroLinks(await page('/projects/rollcall/'))).toEqual([
      ['Repo on GitHub', 'https://github.com/sirmeili/rollcall'],
      ['Live demo', 'https://rollcall.meilabs.dev'],
      ['3D mockup', 'https://meilabs.dev/mockups/rollcall/'],
    ]);
  });

  it('has no repo button on a private Project, and keeps its extra links', async () => {
    const doc = await page('/projects/hushed/');

    expect(heroLinks(doc)).toEqual([['Write-up', 'https://example.com/hushed']]);
    expect(doc.documentElement.outerHTML).not.toContain('github.com/sirmeili/hushed');
  });
});

/** The Surface cards, in order. */
const surfaceCards = (doc: Document) => [...doc.querySelectorAll('.project-surfaces .surface-card')];

describe('a Project page’s Surfaces', () => {
  it('shows a card per Surface with every part the Stub gives', async () => {
    const [kiosk] = surfaceCards(await page('/projects/rollcall/'));

    expect(text(kiosk.querySelector('h3'))).toBe('Check-in kiosk');
    expect(text(kiosk.querySelector('.surface-kind'))).toBe('Web app');
    expect(text(kiosk.querySelector('.surface-body'))).toBe("A tablet by the door shows who's in. Members tap their badge to check in.");
    expect(kiosk.querySelector('img')?.getAttribute('alt')).toBe("The kiosk's check-in screen with three members in");
    expect(text(kiosk.querySelector('.surface-note'))).toBe("Works offline; syncs when the club's wifi is back.");
    expect([...kiosk.querySelectorAll('.surface-spec .spec-row')].map((row) => [text(row.querySelector('.spec-key')), text(row.querySelector('.spec-val'))])).toEqual([
      ['runs on', 'any tablet browser'],
      ['talks to', 'the server'],
    ]);
    const link = kiosk.querySelector('a.surface-link');
    expect([text(link), link?.getAttribute('href')]).toEqual(['Try the kiosk', 'https://rollcall.meilabs.dev/kiosk']);
  });

  it('leaves out the parts a Surface doesn’t give', async () => {
    const [, scanner] = surfaceCards(await page('/projects/rollcall/'));

    expect(text(scanner.querySelector('h3'))).toBe('Badge scanner');
    expect(text(scanner.querySelector('.surface-kind'))).toBe('Hardware');
    expect(text(scanner.querySelector('.surface-body'))).toBe('A small reader on the wall.');
    expect(scanner.querySelector('img')).toBeNull();
    expect(scanner.querySelector('.surface-note')).toBeNull();
    expect(scanner.querySelector('.surface-spec')).toBeNull();
    expect(scanner.querySelector('a')).toBeNull();
  });

  it('serves the screenshot from the built site as a processed image', async () => {
    const build = await buildFixture('project-pages');
    const img = surfaceCards(await build.page('/projects/rollcall/'))[0].querySelector('img')!;
    const src = img.getAttribute('src')!;

    expect(src).toMatch(/^\/projects\/rollcall\/.+\.webp$/);
    const served = await readFile(path.join(build.outDir, src));
    // The source is a 1600×1000 PNG; the site serves it as WebP, sized for the page.
    expect(served.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(served.subarray(8, 12).toString('latin1')).toBe('WEBP');
    expect(Number(img.getAttribute('width'))).toBeLessThan(1600);
    expect(Number(img.getAttribute('width')) / Number(img.getAttribute('height'))).toBeCloseTo(1.6, 2);
  });

  it('has no Surfaces section when the page: block names none', async () => {
    const doc = await page('/projects/hushed/');

    expect(doc.querySelector('.project-hero')).not.toBeNull();
    expect(doc.querySelector('.project-surfaces')).toBeNull();
  });
});

describe('a Project page built from a page: block', () => {
  it('says at its foot that it’s built from the repo’s meilabs file', async () => {
    const doc = await page('/projects/rollcall/');

    expect(text(doc.querySelector('.project-page-source'))).toBe('This page is built from sirmeili/rollcall’s meilabs.yaml.');
  });
});

describe('a Project page with no page: block', () => {
  it('is today’s page: no hero, no note at its foot', async () => {
    const doc = await page('/projects/plain/');

    expect(text(doc.querySelector('h1'))).toBe('Plain');
    expect(text(doc.querySelector('.page-lead'))).toBe('A Project with no page block.');
    expect(doc.querySelector('.project-hero')).toBeNull();
    expect(doc.querySelector('.project-page-source')).toBeNull();
  });
});

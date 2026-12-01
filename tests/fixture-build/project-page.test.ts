// The Project page (#62): sections written in the Stub's `page:` block, worked
// out from the repo, or absent. The hero is #63.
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

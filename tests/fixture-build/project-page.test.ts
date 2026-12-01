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

describe('a Project page’s status badge (#67)', () => {
  const badge = async (id: string) => text((await page(`/projects/${id}/`)).querySelector('.project-hero .hero-badge'));

  it('shows the latest release when the repo has releases', async () => {
    expect(await badge('rollcall')).toBe('v0.3.0 released');
  });

  it('shows a written release over the repo’s', async () => {
    expect(await badge('tally')).toBe('v2.0.0 released');
  });

  it('shows the Project’s status when there are no releases', async () => {
    expect(await badge('sprout')).toBe('Idea');
  });
});

describe('a Project page’s spec sheet: facts worked out from the repo (#67)', () => {
  /** The spec sheet's rows, as [key, value]. */
  const specRows = (doc: Document) =>
    [...doc.querySelectorAll('.project-spec-sheet .spec-row')].map((row) => [text(row.querySelector('.spec-key')), text(row.querySelector('.spec-val'))]);
  const row = (doc: Document, key: string) =>
    [...doc.querySelectorAll('.project-spec-sheet .spec-row')].find((r) => text(r.querySelector('.spec-key')) === key);

  it('shows the repo’s languages, its latest release with the count, and the written start date', async () => {
    expect(specRows(await page('/projects/rollcall/'))).toEqual([
      ['Languages', 'TypeScript, Python, C++'],
      ['Release', 'v0.3.0 · 2 releases'],
      ['Started', '01 SEP 2026'],
    ]);
  });

  it('links the latest release on a public repo', async () => {
    const link = row(await page('/projects/rollcall/'), 'Release')?.querySelector('a');

    expect(link?.getAttribute('href')).toBe('https://github.com/sirmeili/rollcall/releases/tag/v0.3.0');
  });

  it('dates Started from the first commit when no start date is written', async () => {
    expect(text(row(await page('/projects/hushed/'), 'Started')?.querySelector('.spec-val'))).toBe('04 JUL 2026');
  });

  it('shows a private Project’s release without a link', async () => {
    const release = row(await page('/projects/hushed/'), 'Release');

    expect(text(release?.querySelector('.spec-val'))).toBe('v1.0.0 · 1 release');
    expect(release?.querySelector('a')).toBeNull();
  });

  it('shows written languages, release and start date over the repo’s', async () => {
    expect(specRows(await page('/projects/tally/'))).toEqual([
      ['Languages', 'Rust, WebAssembly'],
      ['Release', 'v2.0.0'],
      ['Started', '01 MAR 2025'],
    ]);
  });

  it('shows no release row, and no other empty row, when the repo has nothing to show', async () => {
    const doc = await page('/projects/sprout/');

    expect(specRows(doc)).toEqual([]);
    expect(doc.querySelector('.project-spec-sheet')).toBeNull();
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

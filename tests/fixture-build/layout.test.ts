import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string) {
  return (await buildFixture('site')).page(sitePath);
}

function menuTopLevel(doc: Document) {
  const menu = doc.querySelector('nav[aria-label="Site menu"]');
  return [...(menu?.querySelectorAll(':scope ul.rail-tree > li > a') ?? [])].map((a) => ({
    text: text(a),
    href: a.getAttribute('href'),
  }));
}

describe('site menu', () => {
  it('lists Home first and Entries just below it', async () => {
    const top = menuTopLevel(await page('/'));

    expect(top.slice(0, 2)).toEqual([
      { text: 'Home', href: '/' },
      { text: 'Entries', href: '/entries/' },
    ]);
  });

  it('lists each Section after Entries, with Whatever’s next last', async () => {
    const top = menuTopLevel(await page('/'));

    expect(top.slice(2)).toEqual([
      { text: 'Projects', href: '/projects/' },
      { text: 'Prototypes', href: '/prototypes/' },
      { text: 'Learning', href: '/learning/' },
      { text: 'Skills', href: '/skills/' },
      { text: 'Whatever’s next', href: '/suggestions/' },
    ]);
  });
});

describe('bays', () => {
  it('shows the five bays in order, numbered, with Whatever’s next last', async () => {
    const doc = await page('/');
    const bays = [...doc.querySelectorAll('.ledger-grid > li')].map((li) => [
      text(li.querySelector('.card-num')),
      text(li.querySelector('.card-open')),
    ]);

    expect(bays).toEqual([
      ['01', 'Projects'],
      ['02', 'Prototypes'],
      ['03', 'Learning'],
      ['04', 'Skills'],
      ['05', 'Whatever’s next'],
    ]);
  });

  it('shows an empty state in the drawer of a bay with no items', async () => {
    // The site fixture now has Next up Suggestions; this one has nothing.
    const doc = await (await buildFixture('no-entries')).page('/');
    const drawer = doc.getElementById('drawer-spec-suggestions');
    const box = doc.createElement('div');
    box.innerHTML = drawer?.innerHTML ?? '';

    expect(text(box.querySelector('.drawer-empty'))).toBe('Nothing here yet.');
  });

  it('gives each bay a drawer with the Section’s summary and a button to its page', async () => {
    const doc = await page('/');
    const learningBay = [...doc.querySelectorAll('.card-open')].find((b) => text(b) === 'Learning');
    const drawer = doc.getElementById(`drawer-spec-${learningBay?.getAttribute('data-drawer-open')}`);
    // Template content is a fragment; read it through innerHTML-parsed markup.
    const box = doc.createElement('div');
    box.innerHTML = drawer?.innerHTML ?? '';

    expect(text(box.querySelector('.drawer-index'))).toBe('SPEC SHEET // 03');
    expect(text(box.querySelector('.drawer-title'))).toBe('Learning');
    expect(text(box.querySelector('.drawer-summary'))).toBe('One Track per topic I’m learning, plus the Courses I’m working through.');
    const go = box.querySelector('a.drawer-go');
    expect(text(go)).toBe('Open Learning page →');
    expect(go?.getAttribute('href')).toBe('/learning/');
  });
});

describe('Section index pages', () => {
  it.each([
    ['/projects/', 'Projects'],
    ['/prototypes/', 'Prototypes'],
    ['/learning/', 'Learning'],
    ['/skills/', 'Skills'],
    ['/suggestions/', 'Whatever’s next'],
  ])('%s is a page titled %s, with breadcrumbs back home', async (path, title) => {
    const doc = await page(path);
    const crumbs = doc.querySelector('nav[aria-label="Breadcrumb"]');

    expect(text(doc.querySelector('h1'))).toBe(title);
    expect(text(crumbs)).toBe(`meilabs / ${title}`);
    expect(crumbs?.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(text(crumbs?.querySelector('[aria-current="page"]'))).toBe(title);
  });

  it('marks the current page in the site menu', async () => {
    const doc = await page('/skills/');
    const current = doc.querySelector('nav[aria-label="Site menu"] [aria-current="page"]');

    expect(current?.getAttribute('href')).toBe('/skills/');
  });
});

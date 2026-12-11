// The Project page (#62): sections written in the Stub's `page:` block, worked
// out from the repo, or absent. The hero is #63.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../scripts/build-fixture.ts';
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
    // RollCall's name is its Wordmark (#85), which reads as its name.
    expect(hero?.querySelector('h1 > svg')?.getAttribute('aria-label')).toBe('RollCall');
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

describe('a Project page’s Wordmark (#82)', () => {
  it('shows the Wordmark inlined in the hero’s heading, named for the Project', async () => {
    const doc = await page('/projects/branded/');
    const h1 = doc.querySelector('.project-hero h1');
    const svg = h1?.querySelector(':scope > svg');

    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label')).toBe('Branded');
    expect(svg?.querySelector('text[fill="#d62828"]')?.textContent).toBe('ded');
    // Nothing else in the heading: its accessible name is the Wordmark's label.
    expect([...h1!.childNodes].filter((n) => n !== svg && n.textContent?.trim())).toEqual([]);
    expect(h1?.innerHTML).not.toContain('<?xml');
    expect(h1?.innerHTML).not.toContain('<!--');
  });

  it('leaves the plain name in the hero’s heading when the Stub names no Wordmark', async () => {
    const h1 = (await page('/projects/benchtop/')).querySelector('.project-hero h1');

    expect(h1?.innerHTML).toBe('Benchtop');
  });

  // The fixture's RollCall has the site's own RollCall Wordmark (#85): its
  // wordmark.svg is a link to projects/rollcall/wordmark.svg.
  it('shows RollCall’s own Wordmark in its hero’s heading, read as "RollCall" and nothing else (#85)', async () => {
    const h1 = (await page('/projects/rollcall/')).querySelector('.project-hero h1')!;
    const svg = h1.querySelector(':scope > svg');
    const own = await readFile(path.join(repoRoot, 'projects/rollcall/wordmark.svg'), 'utf8');

    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label')).toBe('RollCall');
    expect([...h1.childNodes].filter((n) => n !== svg && n.textContent?.trim())).toEqual([]);
    // It's the real one: the same drawing, path for path.
    expect([...svg!.querySelectorAll('path')].map((p) => p.getAttribute('d'))).toEqual([...own.matchAll(/\sd="([^"]*)"/g)].map((m) => m[1]));
  });

  it('leaves the plain name in the tab title, the breadcrumb and the Projects list', async () => {
    const doc = await page('/projects/branded/');
    const list = await page('/projects/');

    expect(doc.title).toMatch(/^Branded\b/);
    expect(text(doc.querySelector('nav.crumbs [aria-current="page"]'))).toBe('Branded');
    expect(list.querySelector('a.ttl[href="/projects/branded/"]')?.innerHTML).toBe('Branded');
  });

  it('prefixes the Wordmark’s ids and the references to them, so they don’t clash with the Sketch’s', async () => {
    const doc = await page('/projects/branded/');
    const wordmark = doc.querySelector('.project-hero h1 svg')!;
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);

    expect([...wordmark.querySelectorAll('[id]')].map((el) => el.id)).toEqual(['wordmark-shade', 'wordmark-ring']);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...wordmark.querySelectorAll('use')].map((use) => use.getAttribute('href') ?? use.getAttribute('xlink:href'))).toEqual([
      '#wordmark-ring',
      '#wordmark-ring',
    ]);
    expect(wordmark.querySelector('use')?.getAttribute('stroke')).toBe('url(#wordmark-shade)');
    // The Sketch keeps its own.
    expect(doc.querySelector('.sketch-ink rect')?.getAttribute('stroke')).toBe('url(#shade)');
  });

  it('prefixes every reference to the Wordmark’s ids however it’s written: spaced, or url() quoted any way', async () => {
    const wordmark = (await page('/projects/lettered/')).querySelector('.project-hero h1 svg')!;
    // Each element's references, as a browser reads them: hrefs trimmed, url()s unquoted.
    const references = [...wordmark.querySelectorAll('*')].flatMap((el) =>
      [...el.attributes].flatMap(({ name, value }) =>
        /href$/.test(name) ? [value.trim()] : [...value.matchAll(/url\(\s*["']?\s*([^"')]*?)\s*["']?\s*\)/g)].map((m) => m[1]),
      ),
    );

    expect([...wordmark.querySelectorAll('[id]')].map((el) => el.id)).toEqual(['wordmark-shade', 'wordmark-ring']);
    expect(references).toEqual(['#wordmark-ring', '#wordmark-shade', '#wordmark-ring', '#wordmark-shade', '#wordmark-shade']);
  });
});

/** A section's rows, as [key, value]. */
const rows = (el: Element | null | undefined) =>
  [...(el?.querySelectorAll('.spec-row') ?? [])].map((row) => [text(row.querySelector('.spec-key')), text(row.querySelector('.spec-val'))]);

describe('a Project page’s spec sheet', () => {
  it('shows the key and value rows from the Stub’s page: block', async () => {
    const doc = await page('/projects/benchtop/');

    expect(rows(doc.querySelector('.project-spec-sheet'))).toEqual([
      ['Runs on', 'Raspberry Pi 5'],
      ['Talks to', 'NFC badge readers'],
    ]);
  });

  it('shows the Stub’s rows first, then the facts worked out from the repo', async () => {
    const doc = await page('/projects/hushed/');

    expect(rows(doc.querySelector('.project-spec-sheet'))).toEqual([
      ['Runs on', 'a home server'],
      ['Release', 'v1.0.0 · 1 release'],
      ['Started', '04 JUL 2026'],
    ]);
  });

  it('sits beside the hero text, under the details table (#60)', async () => {
    const aside = (await page('/projects/benchtop/')).querySelector('.hero-aside');
    const [details, sheet] = [...(aside?.children ?? [])];

    expect(details?.classList.contains('project-spec-sheet')).toBe(false);
    expect(rows(details).map(([key]) => key)).toContain('Status');
    expect(sheet?.classList.contains('project-spec-sheet')).toBe(true);
  });

  it('is absent when the Stub writes no rows and the repo gives no facts', async () => {
    expect((await page('/projects/sprout/')).querySelector('.project-spec-sheet')).toBeNull();
  });

  it('shows Started once, in the spec sheet and not the details table', async () => {
    const doc = await page('/projects/rollcall/');
    const started = [...doc.querySelectorAll('.spec-row')].filter((row) => text(row.querySelector('.spec-key')) === 'Started');

    expect(started).toHaveLength(1);
    expect(started[0].closest('.project-spec-sheet')).not.toBeNull();
    expect(text(started[0].querySelector('.spec-val'))).toBe('01 SEP 2026');
  });
});

describe('a Project page’s How it works', () => {
  it('shows the Stub’s steps in order, numbered, each with a title, body and footer label', async () => {
    const doc = await page('/projects/benchtop/');
    const steps = [...doc.querySelectorAll('.how-it-works li')].map((li) => [
      text(li.querySelector('.step-number')),
      text(li.querySelector('.step-title')),
      text(li.querySelector('.step-body')),
      text(li.querySelector('.step-footer')),
    ]);

    expect(text(doc.querySelector('.how-it-works h2'))).toBe('How it works');
    expect(steps).toEqual([
      ['01', 'Scan', 'A member taps a badge on the reader.', 'scanner hw'],
      ['02', 'Record', 'The server writes the check-in.', 'server'],
    ]);
  });

  it('is absent when the Stub writes no steps', async () => {
    expect((await page('/projects/rollcall/')).querySelector('.how-it-works')).toBeNull();
  });
});

/** Bench notes' stats, as [value, label]. */
const stats = (doc: Document) =>
  [...doc.querySelectorAll('.bench-notes .bench-stats li')].map((li) => [
    text(li.querySelector('.stat-value')),
    text(li.querySelector('.stat-label')),
  ]);

describe('a Project page’s Bench notes', () => {
  it('shows the quote and paragraph from the Stub’s page: block', async () => {
    const bench = (await page('/projects/benchtop/')).querySelector('.bench-notes');

    expect(text(bench?.querySelector('h2'))).toBe('Bench notes');
    expect(text(bench?.querySelector('.bench-quote'))).toBe('The agents wrote the code; I wrote the rules.');
    expect(text(bench?.querySelector('.bench-paragraph'))).toBe('Every change went through an issue, a failing test and a review.');
  });

  it('shows the stats from the meilabs file', async () => {
    const doc = await page('/projects/tallied/');

    expect(stats(doc)).toEqual([
      ['142', 'issues closed'],
      ['90%', 'coverage gate'],
    ]);
    expect(doc.querySelector('.bench-notes .bench-quote')).toBeNull();
    expect(doc.querySelector('.bench-notes .bench-paragraph')).toBeNull();
  });

  it('shows the Stub’s stats over the meilabs file’s', async () => {
    expect(stats(await page('/projects/benchtop/'))).toEqual([['3', 'rules a day']]);
  });

  it('is absent when there is no quote, paragraph or stats', async () => {
    expect((await page('/projects/rollcall/')).querySelector('.bench-notes')).toBeNull();
  });
});

/** Bench notes' Decision records, as [number, title]. */
const decisionRecords = (doc: Document) =>
  [...doc.querySelectorAll('.bench-notes .decision-records li')].map((li) => [
    text(li.querySelector('.record-number')),
    text(li.querySelector('.record-title')),
  ]);

describe('a Project page’s Decision records', () => {
  it('lists the four newest from the repo’s ADR folder, each with its number and first heading', async () => {
    const doc = await page('/projects/minutes/');

    expect(text(doc.querySelector('.bench-notes .decision-records h3'))).toBe('Decision records');
    expect(decisionRecords(doc)).toEqual([
      ['0006', 'Phone app comes last'],
      ['0005', 'Keep check-ins for a year'],
      ['0004', 'One reader per door'],
      ['0003', 'Serve over HTTPS only'],
    ]);
  });

  it('lists the Stub’s featured ones, in its order', async () => {
    expect(decisionRecords(await page('/projects/ledger/'))).toEqual([
      ['0003', 'No deletes, only reversals'],
      ['0001', 'Double-entry from day one'],
    ]);
  });

  it('adds the count of all of them to the bench stats, after the written ones', async () => {
    expect(stats(await page('/projects/minutes/'))).toEqual([
      ['12', 'issues closed'],
      ['6', 'decision records'],
    ]);
    expect(stats(await page('/projects/ledger/'))).toEqual([['3', 'decision records']]);
  });

  it('links each one to its file on a public repo', async () => {
    const links = [...(await page('/projects/ledger/')).querySelectorAll('.decision-records li a')].map((a) => a.getAttribute('href'));

    expect(links).toEqual([
      'https://github.com/sirmeili/ledger/blob/HEAD/docs/adr/0003-no-deletes.md',
      'https://github.com/sirmeili/ledger/blob/HEAD/docs/adr/0001-double-entry.md',
    ]);
  });

  it('shows titles without links on a private repo', async () => {
    const doc = await page('/projects/vault/');

    expect(decisionRecords(doc)).toEqual([['0001', 'Encrypt at rest']]);
    expect(doc.querySelector('.decision-records a')).toBeNull();
    expect(doc.documentElement.outerHTML).not.toContain('github.com/sirmeili/vault');
  });

  it('uses the meilabs file’s decisions: list when the repo has no ADR folder', async () => {
    const doc = await page('/projects/scribbled/');

    expect(decisionRecords(doc)).toEqual([
      ['0002', 'Scan weekly'],
      ['0001', 'Paper first'],
    ]);
    expect(doc.querySelector('.decision-records a')).toBeNull();
  });

  it('counts them in the bench stats only when they’re read from an ADR folder, not from a written decisions: list', async () => {
    expect(stats(await page('/projects/scribbled/'))).toEqual([]);
  });

  it('is absent with neither an ADR folder nor a decisions: list', async () => {
    const doc = await page('/projects/tallied/');

    expect(doc.querySelector('.decision-records')).toBeNull();
    expect(stats(doc).map(([, label]) => label)).not.toContain('decision records');
  });
});

/** The page's Custom sections, in order. */
const customSections = (doc: Document) => [...doc.querySelectorAll('.custom-section')];

/** A card's elements in order, as [kind, what it shows]. */
const cardElements = (card: Element) =>
  [...card.children].map((el) => {
    if (el.matches('.custom-text')) return ['text', el.innerHTML];
    if (el.matches('.custom-image')) {
      const img = el.querySelector('img');
      return ['image', img?.getAttribute('alt'), text(el.querySelector('figcaption')) ?? null];
    }
    if (el.matches('a.custom-link')) return ['link', text(el), el.getAttribute('href')];
    return ['?', el.outerHTML];
  });

describe('a Project page’s Custom sections (#98)', () => {
  it('sit after Surfaces and before the Build log, in the Stub’s order', async () => {
    const doc = await page('/projects/benchtop/');
    const blocks = [...doc.querySelector('article.project-page')!.children].filter((el) => el.matches('section.block')).map((s) =>
      s.matches('.custom-section') ? text(s.querySelector('h2')) : s.getAttribute('class')?.split(/\s+/)[1],
    );
    const from = blocks.indexOf('project-surfaces');

    expect(blocks.slice(from, from + 6)).toEqual(['project-surfaces', 'Made on the bench', 'Also on the bench', 'Rendered with it', 'Parts on the bench', 'project-build-log']);
  });

  it('show the heading and the note in the section-head row, and are labelled by the heading', async () => {
    const [made, also] = customSections(await page('/projects/benchtop/'));
    const head = made.querySelector(':scope > .section-head');

    expect(text(head?.querySelector('h2.section-title'))).toBe('Made on the bench');
    expect(head?.querySelector('.section-rule')).not.toBeNull();
    expect(text(head?.querySelector('.section-note'))).toBe('3 builds');
    expect(made.getAttribute('aria-labelledby')).toBe(head?.querySelector('h2')?.id);
    expect(also.querySelector('.section-note')).toBeNull();
    expect(also.getAttribute('aria-labelledby')).toBe(also.querySelector('h2')?.id);
    expect(also.querySelector('h2')?.id).not.toBe(head?.querySelector('h2')?.id);
  });

  it('are anchored apart from the page’s own ids, even when headed like one ("Main", "Build log title")', async () => {
    const doc = await page('/projects/anchored/');
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);

    expect(customSections(doc).map((s) => text(s.querySelector('h2')))).toEqual(['Main', 'Build log title']);
    expect(ids).toContain('main');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('show a cards section as one card per item, each with its elements in written order', async () => {
    const [made] = customSections(await page('/projects/benchtop/'));
    const cards = [...made.querySelectorAll('.custom-card')];

    expect(cards.map(cardElements)).toEqual([
      [
        ['text', 'A <em>walnut</em> box for the reader.'],
        ['image', 'The walnut box on the bench', 'Oiled, not varnished.'],
        ['link', 'How it was made', 'https://example.com/box'],
      ],
      [
        ['link', 'Parts list', 'https://example.com/parts'],
        ['image', 'The box from above', null],
        ['text', 'Plain words after.'],
      ],
    ]);
  });

  it('show a card link to a catalog item as the item’s name, linking to its page (#99)', async () => {
    const [, also, rendered] = customSections(await page('/projects/benchtop/'));

    expect([...also.querySelectorAll('.custom-card')].map(cardElements)).toEqual([
      [['text', 'A lamp.']],
      [['link', 'Jig', '/prototypes/jig/'], ['text', 'Where the lamp started.']],
    ]);
    expect(text(rendered.querySelector('h2'))).toBe('Rendered with it');
    expect([...rendered.querySelectorAll('.custom-card')].map(cardElements)).toEqual([
      [['link', 'RollCall', '/projects/rollcall/']],
      [['link', 'Club newsletter', 'https://example.com/newsletter']],
    ]);
  });

  it('leave the old “Rendered with it” section off the page (#99)', async () => {
    expect((await page('/projects/benchtop/')).querySelector('.rendered-with')).toBeNull();
  });

  it('show a grid section as rows in the Build log’s style, the name or link on the left and the value, if any, on the right (#100)', async () => {
    const grid = customSections(await page('/projects/benchtop/')).find((s) => text(s.querySelector('h2')) === 'Parts on the bench')!;
    const rows = [...grid.querySelectorAll('ol.log-rows > li.log-row')];

    expect(text(grid.querySelector('.section-note'))).toBe('4 parts');
    expect(
      rows.map((row) => {
        const name = row.querySelector('.log-name');
        return [name?.tagName.toLowerCase(), text(name), name?.getAttribute('href') ?? null, text(row.querySelector('.log-state')) ?? null];
      }),
    ).toEqual([
      ['span', 'Walnut offcut', null, '2 left'],
      ['a', 'Reader board', 'https://example.com/reader', 'v2'],
      ['a', 'RollCall', '/projects/rollcall/', 'In use'],
      ['span', 'Spare screws', null, null],
    ]);
  });

  it('serve card images from the built site, bare, as processed images', async () => {
    const [made] = customSections(await page('/projects/benchtop/'));
    const image = made.querySelector('.custom-card .custom-image')!;

    expect(image.querySelector('img')?.getAttribute('src')).toMatch(/^\/projects\/benchtop\/.+\.webp$/);
    expect(image.querySelector('.surface-frame, .frame-bar')).toBeNull();
  });

  it('are absent from a Project page whose Stub writes none', async () => {
    expect(customSections(await page('/projects/rollcall/'))).toEqual([]);
    expect(customSections(await page('/projects/hushed/'))).toEqual([]);
  });
});

/** A prose section's paragraphs and image in order, as [kind, what it shows]; an image also gives its side. */
const proseElements = (section: Element) =>
  [...section.querySelector('.custom-prose-body')!.children].map((el) => {
    if (el.matches('p.custom-text')) return ['text', el.innerHTML];
    if (el.matches('figure.custom-image')) {
      return ['image', el.querySelector('img')?.getAttribute('alt'), text(el.querySelector('figcaption')) ?? null, el.getAttribute('data-side')];
    }
    return ['?', el.outerHTML];
  });

describe('a Project page’s prose Custom sections (#101)', () => {
  it('show the paragraphs and the image in written order, the image on the side the Stub names', async () => {
    const [story] = customSections(await page('/projects/branded/'));

    expect(story.getAttribute('class')).toContain('custom-prose');
    expect(proseElements(story)).toEqual([
      ['text', 'It started as a <em>sign-in sheet</em> on a clipboard.'],
      ['image', 'The kiosk by the door', 'Where the clipboard was.', 'left'],
      ['text', 'Now the kiosk sits by the door.'],
      ['text', 'Members tap their badge.'],
    ]);
  });

  it('put the image on the right when the Stub names no side', async () => {
    const [, kiosk] = customSections(await page('/projects/branded/'));

    expect(proseElements(kiosk)).toEqual([
      ['image', 'The kiosk up close', null, 'right'],
      ['text', 'A tablet in a wooden stand.'],
    ]);
    expect(kiosk.querySelector('img')?.getAttribute('src')).toMatch(/^\/projects\/branded\/.+\.webp$/);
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

  it('frames a screenshot as its frame: says, and leaves one without frame: bare (#60)', async () => {
    const [kiosk, , tablet] = surfaceCards(await page('/projects/rollcall/'));

    expect(kiosk.querySelector('.surface-frame.frame-browser img')?.getAttribute('alt')).toBe("The kiosk's check-in screen with three members in");
    expect(tablet.querySelector('img')?.getAttribute('alt')).toBe('The tablet by the door');
    expect(tablet.querySelector('.surface-frame')).toBeNull();
  });

  it('marks a Cut-out Surface screenshot, and leaves another screenshot with no frame: unmarked (#116)', async () => {
    const [controller, kiosk] = surfaceCards(await page('/projects/traced/'));

    const cutout = controller.querySelector('img')!;
    expect(cutout.getAttribute('alt')).toBe('A line drawing of the controller');
    expect(cutout.classList.contains('cutout')).toBe(true);
    expect(controller.querySelector('.surface-frame')).toBeNull();

    const framed = kiosk.querySelector('img')!;
    expect(framed.getAttribute('alt')).toBe('The kiosk');
    expect(framed.classList.contains('cutout')).toBe(false);
    expect(kiosk.querySelector('.surface-frame')).toBeNull();
  });

  it('has no Surfaces section when the page: block names none', async () => {
    const doc = await page('/projects/hushed/');

    expect(doc.querySelector('.project-hero')).not.toBeNull();
    expect(doc.querySelector('.project-surfaces')).toBeNull();
  });
});

/** A screenshot's box on the Sketch's frame, as the percentages it's placed at. */
const placed = (img: Element) => {
  const style = img.getAttribute('style') ?? '';
  const pct = (prop: string) => Number(new RegExp(`(?:^|;)\\s*${prop}:\\s*([\\d.]+)%`).exec(style)?.[1]);
  return { left: pct('left'), top: pct('top'), width: pct('width'), height: pct('height') };
};

describe('a Project page’s Sketch (#66)', () => {
  it('opens the page with the Sketch inlined, so its ink follows the theme', async () => {
    const doc = await page('/projects/rollcall/');
    const figure = doc.querySelector('.project-hero .sketch-figure');
    const svg = figure?.querySelector('.sketch-ink svg');

    expect(svg?.getAttribute('viewBox')).toBe('0 0 1000 520');
    expect(svg?.querySelector('.sketch-kiosk')?.getAttribute('stroke')).toBe('currentColor');
    expect(figure?.innerHTML).not.toContain('<?xml');
  });

  it('places each screenshot in its box on the 1000×520 frame, with its alt text', async () => {
    const doc = await page('/projects/rollcall/');
    const shots = [...doc.querySelectorAll('.sketch-figure .sketch-shot')];

    expect(shots.map((img) => img.getAttribute('alt'))).toEqual(["The kiosk's check-in screen", "The scanner's status screen"]);
    expect(shots.map(placed)).toEqual([
      { left: 4, top: 10, width: 56, height: 70 },
      { left: 64, top: 20, width: 32, height: 60 },
    ]);
    expect(shots[0].getAttribute('src')).toBe('/projects/rollcall/images/kiosk.png.webp');
  });

  it('marks a Cut-out among framed screenshots, with its alt text and box unchanged (#115)', async () => {
    const doc = await page('/projects/traced/');
    const shots = [...doc.querySelectorAll('.sketch-figure .sketch-shot')];

    expect(shots.map((img) => [img.getAttribute('alt'), img.classList.contains('cutout')])).toEqual([
      ['The kiosk', false],
      ['A line drawing of the controller', true],
      ['The scanner', false],
    ]);
    expect(placed(shots[1])).toEqual({ left: 30, top: 40, width: 30, height: 40 });
    expect(shots[1].getAttribute('src')).toBe('/projects/traced/images/drawing.svg');
  });

  it('has a slider for the wipe and a replay button', async () => {
    const figure = (await page('/projects/rollcall/')).querySelector('.sketch-figure')!;

    expect(figure.querySelector('input[type="range"]')?.getAttribute('aria-label')).toBe('Sketch to screenshots');
    expect(text(figure.querySelector('button'))).toBe('Replay');
  });

  it('has no Sketch when the page: block names none', async () => {
    const doc = await page('/projects/hushed/');

    expect(doc.querySelector('.project-hero')).not.toBeNull();
    expect(doc.querySelector('.sketch-figure')).toBeNull();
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

describe('a Project page’s Build log (#69)', () => {
  /** A list of Build log rows, as [code, name, state, href]. */
  const logRows = (list: Element | null | undefined) =>
    [...(list?.querySelectorAll('li') ?? [])].map((li) => [
      text(li.querySelector('.log-code')) ?? null,
      text(li.querySelector('.log-name')) ?? null,
      text(li.querySelector('.log-state')),
      li.querySelector('a')?.getAttribute('href') ?? null,
    ]);
  const shown = (doc: Document) => logRows(doc.querySelector('.project-build-log .log-shown'));
  const folded = (doc: Document, which: 'planned' | 'built') => {
    const more = doc.querySelector(`.project-build-log .log-more-${which}`);
    return { summary: text(more?.querySelector('summary')), rows: logRows(more) };
  };

  it('shows closed milestones off the Roadmap first, then the Roadmap with one row per milestone where its first item sits, then open milestones off the Roadmap (#75)', async () => {
    const doc = await page('/projects/roster/');

    expect(text(doc.querySelector('.project-build-log h2'))).toBe('Build log');
    expect(shown(doc)).toEqual([
      ['M0', 'Paper sheets', 'Built', 'https://github.com/sirmeili/roster/milestone/1'],
      ['M2', 'Planning', 'Built', 'https://github.com/sirmeili/roster/milestone/3'],
      ['M1', 'Sign-in', 'Built', 'https://github.com/sirmeili/roster/milestone/2'],
      ['M3a', 'The kiosk', 'In progress', 'https://github.com/sirmeili/roster/milestone/4'],
      [null, 'Dark mode', 'In progress', 'https://github.com/sirmeili/roster/issues/8'],
      ['M10', 'Print requests, Phase 2', 'In progress', 'https://github.com/sirmeili/roster/milestone/5'],
      [null, 'Phone app', 'Planned', 'https://github.com/sirmeili/roster/milestone/6'],
      [null, 'Export to CSV', 'Planned', 'https://github.com/sirmeili/roster/issues/9'],
      [null, 'Guest passes', 'Planned', 'https://github.com/sirmeili/roster/issues/10'],
      [null, 'Club logo', 'Planned', 'https://github.com/sirmeili/roster/issues/11'],
      ['M11', 'Badges', 'Planned', 'https://github.com/sirmeili/roster/milestone/7'],
    ]);
  });

  it('shows a written history in place of the closed milestones off the Roadmap, and still works out the rest (#75)', async () => {
    expect(shown(await page('/projects/chronicle/'))).toEqual([
      ['M0', 'Written first', 'Built', null],
      ['M1', 'Written second', 'Built', null],
      ['M2', 'Lights', 'Planned', 'https://github.com/sirmeili/chronicle/milestone/2'],
      [null, 'Paint', 'Planned', 'https://github.com/sirmeili/chronicle/issues/3'],
      ['M3', 'Later', 'In progress', 'https://github.com/sirmeili/chronicle/milestone/3'],
    ]);
  });

  it('shows no history for a written empty history, even with closed milestones off the Roadmap (#75)', async () => {
    expect(shown(await page('/projects/cleared/'))).toEqual([
      [null, 'Tidy up', 'Planned', 'https://github.com/sirmeili/cleared/issues/2'],
    ]);
  });

  it('shows history, then the Roadmap’s items as rows of their own, for a repo with no milestones (#75)', async () => {
    expect(shown(await page('/projects/olden/'))).toEqual([
      ['M4', 'The old way', 'In progress', null],
      [null, 'M5 The newer way', 'Planned', 'https://github.com/sirmeili/olden/issues/3'],
    ]);
    expect(folded(await page('/projects/olden/'), 'built').rows).toEqual([
      [null, 'M5 The new way', 'Built', 'https://github.com/sirmeili/olden/issues/2'],
    ]);
  });

  it('folds Planned items after the next three under "More planned", and closed items under "More built"', async () => {
    const doc = await page('/projects/roster/');

    expect(folded(doc, 'planned')).toEqual({
      summary: 'More planned (2)',
      rows: [
        [null, 'Monthly reports', 'Planned', 'https://github.com/sirmeili/roster/issues/12'],
        [null, 'Badge colours', 'Planned', 'https://github.com/sirmeili/roster/issues/13'],
      ],
    });
    expect(folded(doc, 'built')).toEqual({
      summary: 'More built (2)',
      rows: [
        [null, 'Fix a typo in the footer', 'Built', 'https://github.com/sirmeili/roster/issues/7'],
        [null, 'Tidy the docs', 'Built', 'https://github.com/sirmeili/roster/issues/15'],
      ],
    });
  });

  it('doesn’t link a private Project’s rows to its issues', async () => {
    const doc = await page('/projects/quietlog/');

    expect(shown(doc)).toEqual([
      ['M1', null, 'Built', null],
      [null, 'Notes view', 'Planned', null],
    ]);
    expect(doc.documentElement.outerHTML).not.toContain('github.com/sirmeili/quietlog');
  });

  it('shows a written build-log in place of the milestones, Roadmap and history, as written', async () => {
    const doc = await page('/projects/scripted/');

    expect(shown(doc)).toEqual([
      ['M1', 'First cut', 'Built', null],
      ['M2', 'Second cut', 'In progress', null],
      [null, 'Polish', 'Planned', null],
    ]);
    expect(doc.querySelector('.project-build-log details')).toBeNull();
  });

  it('is absent with no roadmap, history or build-log', async () => {
    expect((await page('/projects/sprout/')).querySelector('.project-build-log')).toBeNull();
  });

  describe('counts its Built milestones in its heading, as the canvas does (#60)', () => {
    const count = async (id: string) => text((await page(`/projects/${id}/`)).querySelector('.project-build-log .log-count'));

    it('counts every milestone row, with a code or not, shown or folded', async () => {
      // roster: M0, M2, M1 Built; M3a, M10 In progress; Phone app, M11 Planned.
      expect(await count('roster')).toBe('3 of 7 milestones');
    });

    it('counts a written row as a milestone when it has a code', async () => {
      expect(await count('scripted')).toBe('1 of 2 milestones');
      expect(await count('chronicle')).toBe('2 of 4 milestones');
    });

    it('shows no count when there are no milestones', async () => {
      expect(await count('cleared')).toBeUndefined();
    });
  });
});

describe('a Project page’s status badge: the Milestone in progress (#69)', () => {
  const badge = async (id: string) => text((await page(`/projects/${id}/`)).querySelector('.project-hero .hero-badge'));

  it('shows the first In progress Milestone when there’s no release', async () => {
    expect(await badge('roster')).toBe('M3a in progress');
  });

  it('shows the status when no Milestone is in progress', async () => {
    expect(await badge('quietlog')).toBe('Active');
  });

  it('takes the Milestone from the Roadmap’s rows only, not from an open milestone off the Roadmap (#75)', async () => {
    // chronicle's M3 is In progress but has no Roadmap items; its Roadmap's M2 is Planned.
    expect(await badge('chronicle')).toBe('Active');
  });

  it('takes the Milestone from GitHub milestones only, not from history', async () => {
    expect(await badge('olden')).toBe('Paused');
  });

  it('takes the Milestone from GitHub milestones only, not from a written build-log', async () => {
    // scripted's written build-log has M2 In progress; its milestones are all Planned or Built.
    expect(await badge('scripted')).toBe('Active');
  });
});

describe('a Project page built from a page: block', () => {
  it('says at its foot that it’s built from the repo’s meilabs file', async () => {
    const doc = await page('/projects/rollcall/');

    expect(text(doc.querySelector('.project-page-source'))).toBe('This page is built from sirmeili/rollcall’s meilabs.yaml.');
  });
});

describe('a Project page with no page: block, whose repo has facts to show', () => {
  const sheet = (doc: Document) => rows(doc.querySelector('.project-spec-sheet'));

  it('shows the languages and the start date worked out from the repo in its spec sheet', async () => {
    expect(sheet(await page('/projects/unwritten/'))).toEqual([
      ['Languages', 'Go'],
      ['Started', '02 JUN 2026'],
    ]);
  });

  it('shows the Build log from its Roadmap', async () => {
    const doc = await page('/projects/unwritten/');

    const row = doc.querySelector('.project-build-log .log-shown li');

    expect([text(row?.querySelector('.log-code')), text(row?.querySelector('.log-name')), text(row?.querySelector('.log-state'))]).toEqual([
      'M1',
      'First light',
      'In progress',
    ]);
  });

  it('shows Bench notes with the written stats, the Decision record count and the records from the ADR folder', async () => {
    const doc = await page('/projects/unwritten/');

    expect(stats(doc)).toEqual([
      ['40', 'issues closed'],
      ['1', 'decision record'],
    ]);
    expect(decisionRecords(doc)).toEqual([['0001', 'Start small']]);
  });

  it('shows the status badge worked out from the repo', async () => {
    expect(text((await page('/projects/unwritten/')).querySelector('.hero-badge'))).toBe('M1 in progress');
  });

  it('keeps its name, summary, details, and says it’s built from the meilabs file', async () => {
    const doc = await page('/projects/unwritten/');

    expect(text(doc.querySelector('h1'))).toBe('Unwritten');
    expect(text(doc.querySelector('.page-lead'))).toBe('A Project with no page block whose repo follows the conventions.');
    expect(doc.querySelector('.hero-tagline')).toBeNull();
    expect(text(doc.querySelector('.project-page-source'))).toBe('This page is built from sirmeili/unwritten’s meilabs.yaml.');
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

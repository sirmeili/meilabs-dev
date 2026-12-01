import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fixtureOutDir } from '../../scripts/build-fixture.ts';
import { buildFixture, expectBuildError } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const texts = (els: Iterable<Element>) => [...els].map((el) => text(el));

async function page(sitePath: string) {
  return (await buildFixture('site')).page(sitePath);
}

const TRACK = '/learning/agentic-engineering/';

describe('the Learning index', () => {
  it('shows a tile per Track with its Mission line, counts of Areas, records and Lessons, and start date', async () => {
    const doc = await page('/learning/');
    const tiles = [...doc.querySelectorAll('.track-tiles a.tile')].map((tile) => ({
      href: tile.getAttribute('href'),
      name: text(tile.querySelector('.t-name')),
      mission: text(tile.querySelector('.t-desc')),
      foot: text(tile.querySelector('.t-foot')),
    }));

    expect(tiles).toEqual([
      {
        href: TRACK,
        name: 'Agentic engineering',
        mission: 'I want to ship software written with AI agents that I can trust in production.',
        foot: '3 AREAS · 4 RECORDS · 3 LESSONS SINCE 02 OCT 2026',
      },
      {
        href: '/learning/languages/',
        name: 'Programming languages',
        mission: "I want to read and write a few more languages well enough to review an agent's code in them.",
        foot: '0 AREAS · 0 RECORDS · 0 LESSONS SINCE 19 NOV 2026',
      },
    ]);
  });

  it('keeps its title and breadcrumbs', async () => {
    const doc = await page('/learning/');

    expect(text(doc.querySelector('h1'))).toBe('Learning');
    expect(text(doc.querySelector('nav[aria-label="Breadcrumb"]'))).toBe('meilabs / Learning');
  });
});

describe('a Track page', () => {
  it('opens with the Track’s title, Mission and start date, under breadcrumbs', async () => {
    const doc = await page(TRACK);

    expect(text(doc.querySelector('h1'))).toBe('Agentic engineering');
    expect(text(doc.querySelector('nav[aria-label="Breadcrumb"]'))).toBe('meilabs / Learning / Agentic engineering');
    const mission = text(doc.querySelector('.mission'));
    expect(mission).toContain('I want to ship software written with AI agents that I can trust in production.');
    expect(mission).toContain('I can hand an agent a ticket and review a pull request');
    expect(mission).not.toContain('Mission: Agentic engineering');
    expect(text(doc.querySelector('.track-started'))).toBe('STARTED 02 OCT 2026');
  });

  it('shows the Area map: one tile per Area, in areas.yaml order, with status and counts', async () => {
    const doc = await page(TRACK);
    const tiles = [...doc.querySelectorAll('.area-map a.tile')].map((tile) => ({
      href: tile.getAttribute('href'),
      name: text(tile.querySelector('.t-name')),
      status: text(tile.querySelector('.t-status')),
      counts: text(tile.querySelector('.t-foot')),
    }));

    expect(tiles).toEqual([
      {
        href: `${TRACK}testing-ai-written-code/`,
        name: 'Testing AI-written code',
        status: 'working',
        counts: '2 RECORDS · 1 LESSON · 1 ENTRY',
      },
      { href: `${TRACK}evals/`, name: 'Evals', status: 'exploring', counts: '1 RECORD · 1 LESSON · 0 ENTRIES' },
      { href: `${TRACK}orchestration/`, name: 'Orchestration', status: 'parked', counts: '0 RECORDS · 0 LESSONS · 0 ENTRIES' },
    ]);
  });

  it('lists what I’ve learned, newest first, with each record’s date from git and its Area', async () => {
    const doc = await page(TRACK);
    const records = [...doc.querySelectorAll('#learned .rec')];

    expect(records.map((r) => r.id)).toEqual(['lr-0004', 'lr-0003', 'lr-0002', 'lr-0001']);
    expect(text(records[1].querySelector('.r-title'))).toBe("A test only counts once I've seen it fail");
    expect(text(records[1].querySelector('.r-body'))).toContain('I check each new test fails without the change.');
    expect(text(records[1].querySelector('.r-meta'))).toContain('03 NOV 2026');
    expect(records[1].querySelector('.r-meta a')?.getAttribute('href')).toBe(`${TRACK}testing-ai-written-code/`);
  });

  it('lists the Entries about the Track or any of its Areas', async () => {
    const doc = await page(TRACK);

    expect(texts(doc.querySelectorAll('.track-entries li.row a.ttl'))).toEqual([
      'Browser tests run in CI',
      'First light on the bench',
    ]);
  });
});

describe('a Track with no Areas', () => {
  it('shows its Mission and “Not started yet”, and no Area map', async () => {
    const doc = await page('/learning/languages/');

    expect(text(doc.querySelector('h1'))).toBe('Programming languages');
    expect(text(doc.querySelector('.mission'))).toContain('well enough to review');
    expect(text(doc.querySelector('.not-started'))).toBe('Not started yet');
    expect(doc.querySelector('.area-map')).toBeNull();
  });
});

describe('an Area page', () => {
  it('has breadcrumbs through its Track', async () => {
    const doc = await page(`${TRACK}evals/`);
    const crumbs = doc.querySelector('nav[aria-label="Breadcrumb"]');

    expect(text(doc.querySelector('h1'))).toBe('Evals');
    expect(text(crumbs)).toBe('meilabs / Learning / Agentic engineering / Evals');
    expect([...(crumbs?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'))).toEqual(['/', '/learning/', TRACK]);
  });

  it('lists only its own Learning records and Entries', async () => {
    const evals = await page(`${TRACK}evals/`);
    const testing = await page(`${TRACK}testing-ai-written-code/`);

    expect([...evals.querySelectorAll('.area-records .rec')].map((r) => r.id)).toEqual(['lr-0002']);
    expect(evals.querySelectorAll('.area-entries li.row')).toHaveLength(0);
    expect([...testing.querySelectorAll('.area-records .rec')].map((r) => r.id)).toEqual(['lr-0003', 'lr-0001']);
    expect(texts(testing.querySelectorAll('.area-entries li.row a.ttl'))).toEqual(['Browser tests run in CI']);
  });

  it('shows a row of the Track’s other Areas', async () => {
    const doc = await page(`${TRACK}evals/`);

    expect(texts(doc.querySelectorAll('.other-areas a'))).toEqual(['Testing AI-written code', 'Orchestration']);
  });

  it('links to the previous and next Areas in areas.yaml order', async () => {
    const middle = await page(`${TRACK}evals/`);
    const first = await page(`${TRACK}testing-ai-written-code/`);
    const last = await page(`${TRACK}orchestration/`);

    expect(middle.querySelector('a[rel="prev"]')?.getAttribute('href')).toBe(`${TRACK}testing-ai-written-code/`);
    expect(text(middle.querySelector('a[rel="prev"]'))).toBe('← Testing AI-written code');
    expect(middle.querySelector('a[rel="next"]')?.getAttribute('href')).toBe(`${TRACK}orchestration/`);
    expect(text(middle.querySelector('a[rel="next"]'))).toBe('Orchestration →');
    expect(first.querySelector('a[rel="prev"]')).toBeNull();
    expect(last.querySelector('a[rel="next"]')).toBeNull();
  });
});

describe('a superseded Learning record', () => {
  it.each([TRACK, `${TRACK}testing-ai-written-code/`])(
    'is struck through on %s, with a “changed my mind” note linking to the record that replaced it',
    async (sitePath) => {
      const doc = await page(sitePath);
      const old = doc.getElementById('lr-0001');
      const note = old?.querySelector('.margin-note');
      const link = old?.querySelector('a.superseded-by');

      expect(old?.classList.contains('superseded')).toBe(true);
      expect(doc.getElementById('lr-0003')?.classList.contains('superseded')).toBe(false);
      expect(text(note)).toBe('changed my mind 03 nov 2026 →');
      expect(link?.getAttribute('href')).toBe(`${TRACK}#lr-0003`);
      expect(text(link)).toBe("A test only counts once I've seen it fail");
    },
  );
});

describe('NOTES.md', () => {
  async function filesUnder(dir: string): Promise<string[]> {
    const found: string[] = [];
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) found.push(...(await filesUnder(full)));
      else found.push(full);
    }
    return found;
  }

  it('is never published', async () => {
    const build = await buildFixture('site');
    expect(build.passed).toBe(true);
    const files = await filesUnder(fixtureOutDir('site'));

    expect(files.length).toBeGreaterThan(0);

    expect(files.filter((f) => /notes/i.test(path.basename(f)))).toEqual([]);
    for (const file of files) {
      expect(await readFile(file, 'utf8'), file).not.toContain('SCRATCHPAD-NEVER-PUBLISH');
    }
  });
});

describe('Tracks and Areas in the navigation', () => {
  it('lists the Tracks, each with its Areas, under Learning in the site menu', async () => {
    const doc = await page('/');
    const learning = [...doc.querySelectorAll('nav[aria-label="Site menu"] .rail-tree > li')].find(
      (li) => text(li.querySelector(':scope > a')) === 'Learning',
    );
    const tracks = [...(learning?.querySelectorAll(':scope > ul.lvl2 > li') ?? [])].map((li) => ({
      track: text(li.querySelector(':scope > a')),
      href: li.querySelector(':scope > a')?.getAttribute('href'),
      areas: [...li.querySelectorAll('ul.lvl3 a')].map((a) => [text(a), a.getAttribute('href')]),
    }));

    expect(tracks.slice(0, 2)).toEqual([
      {
        track: 'Agentic engineering',
        href: TRACK,
        areas: [
          ['Testing AI-written code', `${TRACK}testing-ai-written-code/`],
          ['Evals', `${TRACK}evals/`],
          ['Orchestration', `${TRACK}orchestration/`],
        ],
      },
      { track: 'Programming languages', href: '/learning/languages/', areas: [] },
    ]);
  });

  it('lists the Tracks in the Learning bay’s drawer and counts them on the bay', async () => {
    const doc = await page('/');
    const box = doc.createElement('div');
    box.innerHTML = doc.getElementById('drawer-spec-learning')?.innerHTML ?? '';
    const bay = [...doc.querySelectorAll('.ledger-grid > li')].find((li) => text(li.querySelector('.card-open')) === 'Learning');

    expect([...box.querySelectorAll('a')].filter((a) => a.getAttribute('href')?.startsWith('/learning/') && a.getAttribute('href') !== '/learning/')
      .map((a) => [text(a), a.getAttribute('href')])).toEqual([
      ['Agentic engineering', TRACK],
      ['Programming languages', '/learning/languages/'],
    ]);
    expect(text(bay)).toContain('2 TRACKS');
  });
});

describe('Entries about Tracks and Areas', () => {
  it('link to the Track and Area pages, by name', async () => {
    const doc = await page('/entries/');
    const links = [...doc.querySelectorAll('li.row .attach a')].map((a) => [
      a.getAttribute('data-about-type'),
      a.getAttribute('href'),
      text(a),
    ]);

    expect(links).toContainEqual(['track', TRACK, 'Agentic engineering']);
    expect(links).toContainEqual(['area', `${TRACK}testing-ai-written-code/`, 'Testing AI-written code']);
  });

  it('can be filtered on the timeline by Track and Area', async () => {
    const doc = await page('/entries/');

    expect(texts(doc.querySelectorAll('[data-filter="about"] button'))).toEqual(['all', 'track', 'area']);
  });

  it('cite a Learning record as a Source, linking to its anchor on the Track page', async () => {
    const doc = await page('/entries/tests-in-ci/');
    const source = [...doc.querySelectorAll('ul.sources li')].find((li) => text(li.querySelector('.k')) === 'Learning record');

    expect(source?.querySelector('a')?.getAttribute('href')).toBe(`${TRACK}#lr-0003`);
    expect(text(source?.querySelector('a'))).toBe("A test only counts once I've seen it fail");
  });
});

describe('Learning build rules', () => {
  it('fail the build when a Learning record names an Area its Track doesn’t declare', async () => {
    const error = await expectBuildError('a-record-in-an-unknown-area', 'unknown-area');

    expect(error.message).toContain('learning/agentic-engineering/learning-records/0001-go-with-the-vibes.md');
    expect(error.message).toContain('"vibes"');
  });

  it('fail the build on an Area with a reserved slug', async () => {
    const error = await expectBuildError('a-reserved-area-slug', 'reserved-area-slug');

    expect(error.message).toContain('learning/agentic-engineering/areas.yaml');
    expect(error.message).toContain('"lessons"');
  });

  it('fail the build on each broken Track, Area and record ref, and only those', async () => {
    await expectBuildError('broken-learning-refs', 'broken-ref', 'track: knitting');
    await expectBuildError('broken-learning-refs', 'broken-ref', 'area: agentic-engineering/vibes');
    await expectBuildError('broken-learning-refs', 'broken-ref', 'record: agentic-engineering/0009-not-written-yet');
    await expectBuildError('broken-learning-refs', 'broken-ref', /0001-evals-first\.md.*LR-0009/);
    await expectBuildError('broken-learning-refs', 'broken-ref', /courses\/knitting-101\.md.*"knitting"/);

    const build = await buildFixture('broken-learning-refs');
    expect(build.errors.map((e) => e.rule)).toEqual(Array(5).fill('broken-ref'));
  });
});

describe('Courses on the Learning pages', () => {
  it('lists the Courses after the Tracks on the Learning index', async () => {
    const doc = await (await buildFixture('courses')).page('/learning/');

    expect(texts(doc.querySelectorAll('.learning-courses li.row a.ttl'))).toEqual([
      'Evals in practice',
      'The Rust book',
      'Agents from scratch',
    ]);
  });

  it('lists on a Track page the Courses that list the Track, linking back to it by name', async () => {
    const doc = await (await buildFixture('courses')).page('/learning/languages/');
    const rows = [...doc.querySelectorAll('.track-courses li.row')];

    expect(texts(rows.map((r) => r.querySelector('a.ttl')!))).toEqual(['The Rust book']);
    expect(text(rows[0].querySelector('.attach a[href="/learning/languages/"]'))).toBe('Programming languages');
  });
});

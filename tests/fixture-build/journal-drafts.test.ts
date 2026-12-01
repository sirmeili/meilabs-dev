// Entries shaped the way /journal note writes them (spec #38, ticket #40):
// `written:` always set to the run date, `about: []` written out when empty,
// `sources:` possibly empty, and `draft: true` until the Owner approves.
//
// `a-journal-draft` holds one such draft next to a published Entry. The draft
// cites every Source type (commit, issue, record, course, skill and url), and
// the fixture holds the Track, Course and Skill those refs name, so each has a
// page the draft could have shown up on. `a-journal-draft-approved` is the same draft after the Owner
// set `draft: false`, plus a `note` with no Sources or about refs and a
// correction Entry linking to the Entry it corrects.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fixtureOutDir } from '../../scripts/build-fixture.ts';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const DRAFT_TITLE = 'Tried the eval harness on the bench';
const DRAFT_SLUG = 'eval-harness-on-the-bench';

describe('a /journal draft', () => {
  it('builds with every Source type, and appears on no page of the site', async () => {
    const build = await buildFixture('a-journal-draft');
    expect(build.passed, build.output).toBe(true);

    const outDir = fixtureOutDir('a-journal-draft');
    const htmlFiles = (await readdir(outDir, { recursive: true })).filter((f) => f.endsWith('.html'));
    expect(htmlFiles).toEqual(
      expect.arrayContaining([
        path.join('entries', 'index.html'),
        path.join('courses', 'evals-in-practice', 'index.html'),
        path.join('skills', 'red-check', 'index.html'),
        path.join('learning', 'agentic-engineering', 'index.html'),
        path.join('learning', 'agentic-engineering', 'evals', 'index.html'),
      ]),
    );
    for (const file of htmlFiles) {
      const html = await readFile(path.join(outDir, file), 'utf8');
      expect(html, file).not.toContain(DRAFT_TITLE);
      expect(html, file).not.toContain(DRAFT_SLUG);
      expect(html, file).not.toContain('Evals with a harness');
    }
  });
});

describe('a /journal draft the Owner approved', () => {
  it('says "written later, on …" with the run date', async () => {
    const page = await (await buildFixture('a-journal-draft-approved')).page(`/entries/${DRAFT_SLUG}/`);

    expect(text(page.querySelector('h1'))).toBe(DRAFT_TITLE);
    expect(text(page.querySelector('.entry-date'))).toBe('20 NOV 2026');
    expect(text(page.querySelector('.written-later'))).toBe('written later, on 30 NOV 2026');
  });

  it('shows its `url` Source in the "Based on" footer', async () => {
    const page = await (await buildFixture('a-journal-draft-approved')).page(`/entries/${DRAFT_SLUG}/`);
    const sources = [...page.querySelectorAll('.sources li a')].map((a) => ({ text: text(a), href: a.getAttribute('href') }));

    expect(sources).toEqual([{ text: 'Evals with a harness', href: 'https://example.com/talks/evals-with-a-harness' }]);
  });
});

describe('a /journal note with no Sources and no about refs', () => {
  it('builds and has a page with no "Based on" footer', async () => {
    const build = await buildFixture('a-journal-draft-approved');
    expect(build.passed, build.output).toBe(true);
    const page = await build.page('/entries/thinking-about-lessons/');

    expect(text(page.querySelector('.entry-kind'))).toBe('note');
    expect(page.querySelector('.sources')).toBeNull();
  });
});

describe('a correction Entry', () => {
  it('builds, and links to the Entry it corrects', async () => {
    const build = await buildFixture('a-journal-draft-approved');
    const page = await build.page('/entries/eval-harness-correction/');
    const link = page.querySelector(`.entry-body a[href="/entries/${DRAFT_SLUG}/"]`);

    expect(text(link)).toBe(DRAFT_TITLE);
    const target = await build.page(`/entries/${DRAFT_SLUG}/`);
    expect(text(target.querySelector('h1'))).toBe(DRAFT_TITLE);
  });
});

import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string, caseName = 'courses') {
  return (await buildFixture(caseName)).page(sitePath);
}

function rowLinkingTo(doc: Document, href: string) {
  return doc.querySelector(`li.row a.ttl[href="${href}"]`)?.closest('li.row');
}

function details(doc: Document) {
  return Object.fromEntries(
    [...doc.querySelectorAll('.course-details .spec-row')].map((row) => [
      text(row.querySelector('.spec-key')),
      text(row.querySelector('.spec-val')),
    ]),
  );
}

describe('Course page', () => {
  it('shows the title, breadcrumbs, a summary, the details table and the verdict', async () => {
    const doc = await page('/courses/evals-in-practice/');

    expect(text(doc.querySelector('h1'))).toBe('Evals in practice');
    expect(text(doc.querySelector('nav[aria-label="Breadcrumb"]'))).toBe('meilabs / Learning / Courses / Evals in practice');
    expect(text(doc.querySelector('.page-lead'))).toBe('A course by Example Academy.');
    expect(details(doc)).toEqual({
      Kind: 'course',
      Provider: 'Example Academy',
      Status: 'finished',
      Started: '01 SEP 2026',
      Finished: '15 OCT 2026',
      Tracks: 'Agentic engineering',
    });
    expect(doc.querySelector('.course-details a[href="https://example.com/evals-in-practice"]')).not.toBeNull();
    expect(doc.querySelector('.course-details a[href="/learning/agentic-engineering/"]')).not.toBeNull();
    expect(text(doc.querySelector('.course-verdict'))).toBe('Worth it for the grading chapter alone.');
  });

  it('lists the Entries on the Course, and only those', async () => {
    const doc = await page('/courses/evals-in-practice/');
    const rows = [...doc.querySelectorAll('.course-entries li.row a.ttl')].map((a) => a.getAttribute('href'));

    expect(rows).toEqual(['/entries/grading-notes/']);
  });

  it('lists an Entry that cites the Course as a `course:` Source, even when it isn’t about the Course', async () => {
    const doc = await page('/courses/the-rust-book/');
    const rows = [...doc.querySelectorAll('.course-entries li.row a.ttl')].map((a) => a.getAttribute('href'));

    expect(rows).toEqual(['/entries/rust-stalled/']);
  });

  it('leaves out dates it doesn’t have, and says when there are no Entries', async () => {
    const doc = await page('/courses/agents-from-scratch/');

    expect(details(doc)).toEqual({
      Kind: 'video series',
      Provider: 'Some Channel',
      Status: 'planned',
      Tracks: '—',
    });
    expect(doc.querySelector('.course-entries li.row')).toBeNull();
    expect(text(doc.querySelector('.course-entries .empty'))).toBe('No Entries on this Course yet.');
  });
});

describe('abandoned Courses', () => {
  it('open with the failure banner: the Abandoned stamp, why it stopped, what it taught me', async () => {
    const doc = await page('/courses/the-rust-book/');
    const banner = doc.querySelector('.fail-banner');

    expect(text(banner?.querySelector('.stamp'))).toBe('Abandoned');
    expect(text(banner?.querySelector('.why'))).toBe('I stopped at the borrow checker chapter and never went back.');
    expect(text(banner?.querySelector('.taught'))).toBe('What it taught me: Learn a language with a project in hand, not a book in hand.');
    expect(details(doc).Stopped).toBe('20 AUG 2026');
  });

  it('carry the stamp and the "What it taught me" box in the Courses list', async () => {
    const doc = await page('/courses/');
    const row = rowLinkingTo(doc, '/courses/the-rust-book/');

    expect(text(row?.querySelector('.stamp'))).toBe('Abandoned');
    expect(text(row?.querySelector('.taught'))).toBe('What it taught me: Learn a language with a project in hand, not a book in hand.');
  });

  it('don’t stamp Courses that weren’t abandoned', async () => {
    expect((await page('/courses/evals-in-practice/')).querySelector('.fail-banner')).toBeNull();
    const row = rowLinkingTo(await page('/courses/'), '/courses/evals-in-practice/');
    expect(row?.querySelector('.stamp')).toBeNull();
    expect(text(row?.querySelector('.tag'))).toBe('finished');
  });
});

describe('Courses list page', () => {
  it('lists every Course, started newest first and planned ones last', async () => {
    const doc = await page('/courses/');

    expect(text(doc.querySelector('h1'))).toBe('Courses');
    expect(text(doc.querySelector('nav[aria-label="Breadcrumb"]'))).toBe('meilabs / Learning / Courses');
    expect([...doc.querySelectorAll('li.row a.ttl')].map(text)).toEqual([
      'Evals in practice',
      'The Rust book',
      'Agents from scratch',
    ]);
  });

  it('says so when there are no Courses', async () => {
    const doc = await page('/courses/', 'site');

    expect(doc.querySelector('li.row')).toBeNull();
    expect(text(doc.querySelector('.empty'))).toBe('No Courses yet.');
  });
});

describe('Entries about a Course', () => {
  it('link to the Course by its title', async () => {
    const doc = await page('/entries/grading-notes/');
    const link = doc.querySelector('.entry-about a[data-about-type="course"]');

    expect(text(link)).toBe('Evals in practice');
    expect(link?.getAttribute('href')).toBe('/courses/evals-in-practice/');
  });

  it('can be picked out with the timeline’s Course filter', async () => {
    const doc = await page('/entries/');

    expect(doc.querySelector('[data-filter="about"] button[data-value="course"]')).not.toBeNull();
    expect(doc.querySelector('li.row[data-about="course"] a[href="/entries/grading-notes/"]')).not.toBeNull();
  });

  it('show a `course` Source in "Based on", linked to the Course page', async () => {
    const doc = await page('/entries/grading-notes/');
    const source = doc.querySelector('ul.sources li');

    expect(text(source?.querySelector('.k'))).toBe('Course');
    expect(text(source?.querySelector('a'))).toBe('Evals in practice');
    expect(source?.querySelector('a')?.getAttribute('href')).toBe('/courses/evals-in-practice/');
  });
});

describe('Course build rules', () => {
  it('fail the build on an `about:` ref to a Course that doesn’t exist', async () => {
    const error = await expectBuildError('an-entry-about-a-missing-course', 'broken-ref');

    expect(error.message).toContain('2026-11-07-course-notes.md');
    expect(error.message).toContain('course: no-such-course');
  });

  it('fail the build on a `course` Source that doesn’t exist, and pass the one that does', async () => {
    await expectBuildError('a-course-source-that-doesnt-exist', 'broken-ref', 'course: ghost-course');

    const build = await buildFixture('a-course-source-that-doesnt-exist');
    expect(build.errors.map((e) => e.message)).toEqual([expect.stringContaining('course: ghost-course')]);
  });
});

describe('site menu', () => {
  it('lists Courses under Learning, with each Course under it', async () => {
    const doc = await page('/courses/');
    const learning = [...doc.querySelectorAll('nav[aria-label="Site menu"] li.lvl1')].find(
      (li) => text(li.querySelector(':scope > a')) === 'Learning',
    );
    const courses = [...(learning?.querySelectorAll(':scope > ul.lvl2 > li') ?? [])].find(
      (li) => text(li.querySelector(':scope > a')) === 'Courses',
    );

    expect(courses?.querySelector(':scope > a')?.getAttribute('href')).toBe('/courses/');
    expect([...(courses?.querySelectorAll('ul.lvl3 a') ?? [])].map((a) => a.getAttribute('href'))).toEqual([
      '/courses/evals-in-practice/',
      '/courses/the-rust-book/',
      '/courses/agents-from-scratch/',
    ]);
  });
});

import { readFile } from 'node:fs/promises';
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

describe('Lessons on a Track page', () => {
  it('are listed in a picker under the “Written by the AI tutor” bar, the first one shown in an iframe', async () => {
    const doc = await page(TRACK);
    const viewer = doc.querySelector('.track-lessons .lesson-viewer');

    expect(text(viewer?.querySelector('.lesson-bar .ai'))).toBe('WRITTEN BY THE AI TUTOR');
    expect(texts(viewer?.querySelectorAll('.lesson-pick a') ?? [])).toEqual([
      'Red, then green',
      'What an eval scores',
      'Small tickets',
    ]);
    expect([...(viewer?.querySelectorAll('.lesson-pick a') ?? [])].map((a) => a.getAttribute('href'))).toEqual([
      `${TRACK}lessons/0001-red-then-green.html`,
      `${TRACK}lessons/0002-what-an-eval-scores.html`,
      `${TRACK}lessons/0003-small-tickets.html`,
    ]);
    const frame = viewer?.querySelector('iframe');
    expect(frame?.getAttribute('src')).toBe(`${TRACK}lessons/0001-red-then-green.html`);
    expect(frame?.getAttribute('sandbox')).toContain('allow-scripts');
    expect(text(viewer?.querySelector('.lesson-meta'))).toContain('Red, then green');
  });
});

describe('reference pages and RESOURCES.md on a Track page', () => {
  it('lists the reference pages under the “Written by the AI tutor” bar', async () => {
    const doc = await page(TRACK);
    const viewer = doc.querySelector('.track-reference .lesson-viewer');

    expect(text(viewer?.querySelector('.lesson-bar .ai'))).toBe('WRITTEN BY THE AI TUTOR');
    expect(texts(viewer?.querySelectorAll('.lesson-pick a') ?? [])).toEqual(['Test smells']);
    expect(viewer?.querySelector('iframe')?.getAttribute('src')).toBe(`${TRACK}reference/test-smells.html`);
  });

  it('shows RESOURCES.md, rendered, under the “Written by the AI tutor” bar', async () => {
    const doc = await page(TRACK);
    const resources = doc.querySelector('.track-resources');
    const links = [...(resources?.querySelectorAll('.resources a') ?? [])].map((a) => [text(a), a.getAttribute('href')]);

    expect(text(resources?.querySelector('.lesson-bar .ai'))).toBe('WRITTEN BY THE AI TUTOR');
    expect(texts(resources?.querySelectorAll('.resources h2') ?? [])).toEqual(['Knowledge', 'Wisdom (Communities)']);
    expect(links).toEqual([
      ['Test-driven development by example', 'https://example.com/tdd-by-example'],
      ['The agents forum', 'https://example.com/agents-forum'],
    ]);
    expect(text(resources)).not.toContain('Agentic engineering Resources');
  });

  it('show nothing on a Track without them', async () => {
    const doc = await page('/learning/languages/');

    expect(doc.querySelector('.track-reference, .track-resources, .track-lessons')).toBeNull();
  });
});

describe('a Track’s tutor folders', () => {
  const source = (file: string) => path.join('tests/fixtures/site/content/learning/agentic-engineering', file);
  const published = (file: string) => path.join(fixtureOutDir('site'), TRACK, file);

  it.each(['lessons/0001-red-then-green.html', 'lessons/0003-small-tickets.html', 'reference/test-smells.html', 'assets/lesson.css'])(
    'publish %s as it is, at the same path under the Track',
    async (file) => {
      expect((await buildFixture('site')).passed).toBe(true);

      expect(await readFile(published(file), 'utf8')).toBe(await readFile(source(file), 'utf8'));
    },
  );
});

describe('Lessons on an Area page', () => {
  it('are only the Area’s own, under the “Written by the AI tutor” bar', async () => {
    const evals = await page(`${TRACK}evals/`);
    const orchestration = await page(`${TRACK}orchestration/`);
    const viewer = evals.querySelector('.area-lessons .lesson-viewer');

    expect(text(viewer?.querySelector('.lesson-bar .ai'))).toBe('WRITTEN BY THE AI TUTOR');
    expect(texts(viewer?.querySelectorAll('.lesson-pick a') ?? [])).toEqual(['What an eval scores']);
    expect(viewer?.querySelector('iframe')?.getAttribute('src')).toBe(`${TRACK}lessons/0002-what-an-eval-scores.html`);
    expect(orchestration.querySelector('.area-lessons .lesson-viewer')).toBeNull();
  });
});

describe('the Lesson build rule', () => {
  it('fails the build when a Lesson’s <meta name="area"> names an Area its Track doesn’t declare, and only that Lesson', async () => {
    const error = await expectBuildError('a-lesson-in-an-unknown-area', 'unknown-area');

    expect(error.message).toContain('learning/agentic-engineering/lessons/0001-vibe-checks.html');
    expect(error.message).toContain('"vibes"');
    expect((await buildFixture('a-lesson-in-an-unknown-area')).errors).toHaveLength(1);
  });
});

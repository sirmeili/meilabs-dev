import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('the Entries timeline', () => {
  it('groups published Entries by month, newest first', async () => {
    const page = await (await buildFixture('site')).page('/entries/');
    const months = [...page.querySelectorAll('.timeline-month')].map((m) => ({
      month: text(m.querySelector('.month')),
      titles: [...m.querySelectorAll('.row a.ttl')].map(text),
    }));

    expect(months).toEqual([
      {
        month: 'November 2026',
        titles: [
          'Browser tests run in CI',
          'The spec drawer lands',
          'Chose Astro for the site',
          'What I read and watched on evals',
          'Building in the cloud builder',
          'First light on the bench',
        ],
      },
      { month: 'October 2026', titles: ['Kicking off the lab notebook'] },
    ]);
  });

  it('counts the published Entries', async () => {
    const page = await (await buildFixture('site')).page('/entries/');

    expect(text(page.querySelector('.entry-count'))).toBe('7 ENTRIES');
  });

  it('offers a filter by each kind, decision included', async () => {
    const page = await (await buildFixture('site')).page('/entries/');
    const kinds = [...page.querySelectorAll('[data-filter="kind"] button')].map(text);

    expect(kinds).toEqual(['all', 'note', 'milestone', 'dead end', 'decision']);
  });

  it('is linked from breadcrumbs back to the front page', async () => {
    const page = await (await buildFixture('site')).page('/entries/');

    expect(text(page.querySelector('nav.crumbs')).split(/\s*\/\s*/)).toEqual(['meilabs', 'Entries']);
    expect(page.querySelector('nav.crumbs a[href="/"]')).not.toBeNull();
  });
});

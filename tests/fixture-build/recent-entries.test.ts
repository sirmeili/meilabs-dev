import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

async function recentRows(caseName: string) {
  const page = await (await buildFixture(caseName)).page('/');
  return [...page.querySelectorAll('#recent-entries .row')].map((row) => ({
    date: text(row.querySelector('.when')),
    title: text(row.querySelector('a.ttl')),
    href: row.querySelector('a.ttl')?.getAttribute('href'),
    kind: text(row.querySelector('.kind')),
  }));
}

describe('Recent Entries on the front page', () => {
  it('with 7 published Entries, shows the 5 newest, newest first, each linking to its page', async () => {
    expect(await recentRows('site')).toEqual([
      { date: '24 NOV 2026', title: 'Browser tests run in CI', href: '/entries/tests-in-ci/', kind: 'note' },
      { date: '18 NOV 2026', title: 'The spec drawer lands', href: '/entries/drawer-lands/', kind: 'milestone' },
      { date: '12 NOV 2026', title: 'Chose Astro for the site', href: '/entries/chose-astro/', kind: 'decision' },
      { date: '10 NOV 2026', title: 'What I read and watched on evals', href: '/entries/reading-list/', kind: 'note' },
      { date: '05 NOV 2026', title: 'Building in the cloud builder', href: '/entries/cloud-builds/', kind: 'Dead end' },
    ]);
  });

  it('with 3 published Entries, shows all 3', async () => {
    expect((await recentRows('three-entries')).map((r) => r.title)).toEqual(['Third', 'Second', 'First']);
  });

  it('with no published Entries, is hidden', async () => {
    const page = await (await buildFixture('no-entries')).page('/');

    expect(page.querySelector('#recent-entries')).toBeNull();
    expect(page.body.textContent).not.toContain('RECENT ENTRIES');
  });

  it('ends with an "All Entries →" link to the timeline, styled like the drawer’s button', async () => {
    const page = await (await buildFixture('site')).page('/');
    const all = page.querySelector('#recent-entries a.drawer-go');

    expect(text(all)).toBe('All Entries →');
    expect(all?.getAttribute('href')).toBe('/entries/');
  });
});

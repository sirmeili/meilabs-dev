import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('an Entry page', () => {
  it('shows the title, date, kind and text on a card, under breadcrumbs', async () => {
    const page = await (await buildFixture('site')).page('/entries/first-light/');

    expect(text(page.querySelector('h1'))).toBe('First light on the bench');
    expect(text(page.querySelector('nav.crumbs')).split(/\s*\/\s*/)).toEqual(['meilabs', 'Entries', 'First light on the bench']);
    expect(page.querySelector('nav.crumbs a[href="/entries/"]')).not.toBeNull();
    expect(text(page.querySelector('.entry-date'))).toBe('02 NOV 2026');
    expect(text(page.querySelector('.entry-kind'))).toBe('milestone');
    expect(text(page.querySelector('.entry-body'))).toBe('The site builds from files in this repo now.');
  });

  it('says "written later, on …" when the Entry was written after its date', async () => {
    const page = await (await buildFixture('site')).page('/entries/chose-astro/');

    expect(text(page.querySelector('.entry-date'))).toBe('12 NOV 2026');
    expect(text(page.querySelector('.written-later'))).toBe('written later, on 20 NOV 2026');
  });

  it('says nothing about when it was written when that was on its date', async () => {
    const page = await (await buildFixture('site')).page('/entries/first-light/');

    expect(page.querySelector('.written-later')).toBeNull();
    expect(page.body.textContent).not.toContain('written later');
  });
});

describe('a dead-end Entry', () => {
  it('carries the red "Dead end" stamp in Recent Entries and the timeline, with what it taught me', async () => {
    const build = await buildFixture('site');
    for (const [path, list] of [['/', '#recent-entries'], ['/entries/', '#timeline']]) {
      const page = await build.page(path);
      const row = [...page.querySelectorAll(`${list} .row`)].find((r) => text(r.querySelector('a.ttl')) === 'Building in the cloud builder');

      expect(text(row?.querySelector('.stamp')), path).toBe('Dead end');
      expect(text(row?.querySelector('.taught')), path).toBe(
        'What it taught me: Check what a build host can reach before moving the build there.',
      );
    }
  });

  it('carries no stamp on any other kind', async () => {
    const page = await (await buildFixture('site')).page('/entries/');

    expect(page.querySelectorAll('#timeline .stamp')).toHaveLength(1);
  });

  it('opens its page with the failure banner: why it stopped and what it taught me', async () => {
    const page = await (await buildFixture('site')).page('/entries/cloud-builds/');
    const banner = page.querySelector('.fail-banner');

    expect(text(banner?.querySelector('.stamp'))).toBe('Dead end');
    expect(text(banner?.querySelector('.why'))).toBe("The builder couldn't read private repos, and the site needs them.");
    expect(text(banner?.querySelector('.taught'))).toBe(
      'What it taught me: Check what a build host can reach before moving the build there.',
    );
    // The banner comes before the Entry's text.
    const article = page.querySelector('article')!;
    const order = [...article.querySelectorAll('.fail-banner, .entry-body')].map((el) => el.className);
    expect(order).toEqual(['fail-banner', 'entry-body']);
  });

  it('is the only Entry page with a failure banner', async () => {
    const page = await (await buildFixture('site')).page('/entries/first-light/');

    expect(page.querySelector('.fail-banner')).toBeNull();
  });
});

describe('previous/next links on an Entry page', () => {
  async function prevNext(slug: string) {
    const page = await (await buildFixture('site')).page(`/entries/${slug}/`);
    const link = (rel: string) => page.querySelector(`.prev-next a[rel="${rel}"]`)?.getAttribute('href') ?? null;
    return { prev: link('prev'), next: link('next') };
  }

  it('go to the next older and next newer published Entry by date', async () => {
    expect(await prevNext('chose-astro')).toEqual({ prev: '/entries/reading-list/', next: '/entries/drawer-lands/' });
    expect(await prevNext('first-light')).toEqual({ prev: '/entries/kickoff/', next: '/entries/cloud-builds/' });
  });

  it('stop at the oldest and the newest published Entry, skipping drafts', async () => {
    expect(await prevNext('kickoff')).toEqual({ prev: null, next: '/entries/first-light/' });
    expect(await prevNext('tests-in-ci')).toEqual({ prev: '/entries/drawer-lands/', next: null });
  });
});

describe('the "Based on" footer', () => {
  async function sources() {
    const page = await (await buildFixture('site')).page('/entries/reading-list/');
    return [...page.querySelectorAll('.sources li')].map((li) => ({
      text: text(li.querySelector('a')),
      href: li.querySelector('a')?.getAttribute('href'),
      icon: li.querySelector('[data-icon]')?.getAttribute('data-icon'),
    }));
  }

  it('shows a play icon for YouTube, a podcast icon for a known podcast host, and a link icon otherwise', async () => {
    const list = await sources();

    expect(list.slice(0, 4)).toEqual([
      { text: 'Evals in an hour', href: 'https://www.youtube.com/watch?v=abc123', icon: 'play' },
      { text: 'Evals, the short cut', href: 'https://youtu.be/xyz789', icon: 'play' },
      { text: 'The eval show', href: 'https://podcasts.apple.com/us/podcast/the-eval-show/id123', icon: 'podcast' },
      { text: 'A post on evals', href: 'https://example.com/blog/evals', icon: 'link' },
    ]);
  });

  it('lets `medium:` override the guess from the address', async () => {
    const list = await sources();

    expect(list[4]).toMatchObject({ text: 'A talk I only read the slides of', icon: 'link' });
    expect(list[5]).toMatchObject({ text: 'An episode on a host nobody knows', icon: 'podcast' });
  });

  it('links commits and issues on GitHub', async () => {
    const list = await sources();

    expect(list.slice(6)).toEqual([
      { text: 'sirmeili/meilabs-dev@3f2a91c', href: 'https://github.com/sirmeili/meilabs-dev/commit/3f2a91c', icon: 'link' },
      { text: 'sirmeili/meilabs-dev#13', href: 'https://github.com/sirmeili/meilabs-dev/issues/13', icon: 'link' },
    ]);
  });
});

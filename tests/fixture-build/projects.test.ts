// Projects and Prototypes (#31): stubs in this repo, merged over each repo's
// meilabs file, fetched through the GitHub source.
import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string) {
  return (await buildFixture('projects-and-prototypes')).page(sitePath);
}

/** The details table as [key, value] pairs. */
function details(doc: Document) {
  return Object.fromEntries(
    [...doc.querySelectorAll('.spec .spec-row')].map((row) => [text(row.querySelector('.spec-key')), row.querySelector('.spec-val')]),
  );
}

describe('a Project page', () => {
  it('is built from the meilabs file fetched from its repo', async () => {
    const doc = await page('/projects/widget/');
    const rows = details(doc);

    expect(text(doc.querySelector('h1'))).toBe('Widget');
    expect(text(doc.querySelector('.page-lead'))).toBe('A small widget that counts things.');
    expect(text(rows.Status)).toBe('active');
    expect(text(rows.Started)).toBe('01 OCT 2026');
    expect(rows.Repo?.querySelector('a')?.getAttribute('href')).toBe('https://github.com/sirmeili/widget');
    expect(rows['Live at']?.querySelector('a')?.getAttribute('href')).toBe('https://widget.meilabs.dev');
    expect(text(rows.Track)).toBe('agentic-engineering');
    expect(text(rows.Area)).toBe('evals');
    expect(rows.Track?.querySelector('a')?.getAttribute('href')).toBe('/learning/agentic-engineering/');
    expect(rows.Area?.querySelector('a')?.getAttribute('href')).toBe('/learning/agentic-engineering/evals/');
  });

  it('lists the Entries about it, and only those', async () => {
    const doc = await page('/projects/widget/');
    const titles = [...doc.querySelectorAll('.project-entries .row .ttl')].map((a) => text(a));

    expect(titles).toEqual(['The widget counts']);
  });

  it('takes fields from its stub over the fetched ones', async () => {
    const doc = await page('/projects/gadget/');
    const rows = details(doc);

    expect(text(doc.querySelector('h1'))).toBe('Gadget');
    expect(text(doc.querySelector('.page-lead'))).toBe("The stub's summary wins.");
    expect(rows['Live at']?.querySelector('a')?.getAttribute('href')).toBe('https://gadget.meilabs.dev');
    expect(rows.Repo?.querySelector('a')?.getAttribute('href')).toBe('https://github.com/sirmeili/gadget');
    expect(text(rows.Status)).toBe('shipped');
  });

  it('has breadcrumbs back to Projects', async () => {
    const doc = await page('/projects/widget/');

    expect(text(doc.querySelector('nav[aria-label="Breadcrumb"]'))).toBe('meilabs / Projects / Widget');
  });
});

/** A page's recent commit history, as the Visitor reads it. */
function history(doc: Document) {
  return [...doc.querySelectorAll('.item-history .history li')].map((li) => ({
    date: text(li.querySelector('.when')),
    message: text(li.querySelector('.msg')),
    href: li.querySelector('a.sha')?.getAttribute('href'),
  }));
}

describe('a public item’s recent commit history', () => {
  it('shows on a Project page, newest first, one line per commit', async () => {
    expect(history(await page('/projects/widget/'))).toEqual([
      { date: '12 NOV 2026', message: 'Count things twice as fast', href: 'https://github.com/sirmeili/widget/commit/a1b2c3d4e5f6a7b8' },
      { date: '01 OCT 2026', message: 'Start the widget', href: 'https://github.com/sirmeili/widget/commit/0f0e0d0c0b0a0908' },
    ]);
  });

  it('shows on a Prototype page', async () => {
    expect(history(await page('/prototypes/fast-loop/'))).toEqual([
      { date: '08 NOV 2026', message: 'Time the loop', href: 'https://github.com/sirmeili/fast-loop/commit/feedfacefeedface' },
    ]);
  });
});

describe('a Prototype page', () => {
  it('opens with a verdict block, then the question, the answer and what it taught me', async () => {
    const doc = await page('/prototypes/fast-loop/');
    const verdict = doc.querySelector('.verdict');

    expect(text(doc.querySelector('h1'))).toBe('Fast loop');
    expect(verdict?.previousElementSibling?.matches('.page-title, .page-lead')).toBe(true);
    expect(text(verdict?.querySelector('.v-word'))).toBe('Confirmed');
    expect(text(verdict?.querySelector('.v-question'))).toBe('Question: Can a ten-second feedback loop replace the test suite while sketching?');
    expect(text(verdict?.querySelector('.v-answer'))).toBe('Answer: Yes, for sketching. The full suite still runs before merge.');
    expect(text(verdict?.querySelector('.taught'))).toBe('What it taught me: Short loops change what I try.');
  });

  it('shows an open verdict as "Running", with no answer yet', async () => {
    const doc = await page('/prototypes/live-reload/');
    const verdict = doc.querySelector('.verdict');

    expect(text(verdict?.querySelector('.v-word'))).toBe('Running');
    expect(verdict?.querySelector('.v-answer')).toBeNull();
    expect(text(verdict)).toContain('Still running.');
  });

  it('lists the Entries about it', async () => {
    const doc = await page('/prototypes/fast-loop/');
    const titles = [...doc.querySelectorAll('.prototype-entries .row .ttl')].map((a) => text(a));

    expect(titles).toEqual(['The fast loop holds up']);
  });
});

describe('a Prototype that grew into a Project', () => {
  it('links from the Project to the Prototype it grew from', async () => {
    const doc = await page('/projects/gadget/');
    const link = details(doc)['Grew from']?.querySelector('a');

    expect(text(link)).toBe('Fast loop');
    expect(link?.getAttribute('href')).toBe('/prototypes/fast-loop/');
  });

  it('links back from the Prototype to the Project, under what it led to', async () => {
    const doc = await page('/prototypes/fast-loop/');
    const link = doc.querySelector('.verdict .v-led-to a');

    expect(text(doc.querySelector('.verdict .v-led-to'))).toBe('Led to: Gadget');
    expect(link?.getAttribute('href')).toBe('/projects/gadget/');
  });

  it('shows no "Led to" on a Prototype nothing grew from', async () => {
    const doc = await page('/prototypes/live-reload/');

    expect(doc.querySelector('.verdict .v-led-to')).toBeNull();
  });
});

describe('failures', () => {
  it('opens an abandoned Project’s page with the failure banner', async () => {
    const doc = await page('/projects/old-tool/');
    const banner = doc.querySelector('.fail-banner');

    expect(text(banner?.querySelector('.stamp'))).toBe('Abandoned');
    expect(text(banner?.querySelector('.why'))).toBe('The editor grew the same feature.');
    expect(text(banner?.querySelector('.taught'))).toBe('What it taught me: Check what the editor already does first.');
    expect(banner?.nextElementSibling?.matches('.spec')).toBe(true);
  });

  it('opens a refuted Prototype’s page with the failure banner, and stamps its verdict', async () => {
    const doc = await page('/prototypes/no-cache/');
    const banner = doc.querySelector('.fail-banner');

    expect(text(banner?.querySelector('.stamp'))).toBe('Refuted');
    expect(text(banner?.querySelector('.why'))).toBe('Cold builds were four times too slow.');
    expect(banner?.nextElementSibling?.matches('.verdict')).toBe(true);
    expect(text(doc.querySelector('.verdict .stamp'))).toBe('Refuted');
  });

  it('keeps an abandoned Project in the Projects list, stamped, with what it taught me', async () => {
    const doc = await page('/projects/');
    const row = [...doc.querySelectorAll('.rows .row')].find((r) => text(r.querySelector('.ttl')) === 'Old tool');

    expect(text(row?.querySelector('.stamp'))).toBe('Abandoned');
    expect(text(row?.querySelector('.taught'))).toBe('What it taught me: Check what the editor already does first.');
  });

  it('keeps a refuted Prototype in the Prototypes list, stamped, with what it taught me', async () => {
    const doc = await page('/prototypes/');
    const row = [...doc.querySelectorAll('.rows .row')].find((r) => text(r.querySelector('.ttl')) === 'No cache');

    expect(text(row?.querySelector('.stamp'))).toBe('Refuted');
    expect(text(row?.querySelector('.taught'))).toBe('What it taught me: Measure the cold path before removing a cache.');
  });
});

describe('index pages', () => {
  const rows = (doc: Document) =>
    [...doc.querySelectorAll('.rows .row')].map((r) => [
      text(r.querySelector('.ttl')),
      r.querySelector('.ttl')?.getAttribute('href'),
      text(r.querySelector('.status, .stamp')),
    ]);

  it('lists every Project with its status, newest first', async () => {
    expect(rows(await page('/projects/'))).toEqual([
      ['Widget', '/projects/widget/', 'active'],
      ['Gadget', '/projects/gadget/', 'shipped'],
      ['Old tool', '/projects/old-tool/', 'Abandoned'],
    ]);
  });

  it('lists every Prototype with its verdict, newest first', async () => {
    expect(rows(await page('/prototypes/'))).toEqual([
      ['Live reload', '/prototypes/live-reload/', 'running'],
      ['No cache', '/prototypes/no-cache/', 'Refuted'],
      ['Fast loop', '/prototypes/fast-loop/', 'confirmed'],
    ]);
  });
});

describe('drawers and menu', () => {
  async function drawerItems(key: string) {
    const doc = await page('/');
    const template = doc.getElementById(`drawer-spec-${key}`);
    const box = doc.createElement('div');
    box.innerHTML = template?.innerHTML ?? '';
    return [...box.querySelectorAll('.drawer-list li')].map((li) => [
      text(li.querySelector('a')),
      li.querySelector('a')?.getAttribute('href'),
      text(li.querySelector('.tag')),
    ]);
  }

  it('lists the Projects in the Projects bay’s drawer, with their status', async () => {
    expect(await drawerItems('projects')).toEqual([
      ['Widget', '/projects/widget/', 'active'],
      ['Gadget', '/projects/gadget/', 'shipped'],
      ['Old tool', '/projects/old-tool/', 'abandoned'],
    ]);
  });

  it('lists the Prototypes in the Prototypes bay’s drawer, with their verdict', async () => {
    expect(await drawerItems('prototypes')).toEqual([
      ['Live reload', '/prototypes/live-reload/', 'running'],
      ['No cache', '/prototypes/no-cache/', 'refuted'],
      ['Fast loop', '/prototypes/fast-loop/', 'confirmed'],
    ]);
  });

  it('counts them in the bay footers', async () => {
    const doc = await page('/');
    const footers = [...doc.querySelectorAll('.ledger-card')].map((c) => text(c.querySelector('.card-footer')));

    expect(footers.some((f) => f?.includes('3 PROJECTS'))).toBe(true);
    expect(footers.some((f) => f?.includes('3 PROTOTYPES'))).toBe(true);
  });

  it('lists them under their Sections in the site menu', async () => {
    const doc = await page('/');
    const under = (title: string) => {
      const li = [...doc.querySelectorAll('nav[aria-label="Site menu"] ul.rail-tree > li')].find(
        (l) => text(l.querySelector(':scope > a')) === title,
      );
      return [...(li?.querySelectorAll(':scope ul a') ?? [])].map((a) => a.getAttribute('href'));
    };

    expect(under('Projects')).toEqual(['/projects/widget/', '/projects/gadget/', '/projects/old-tool/']);
    expect(under('Prototypes')).toEqual(['/prototypes/live-reload/', '/prototypes/no-cache/', '/prototypes/fast-loop/']);
  });
});

describe('Entries about Projects and Prototypes', () => {
  it('can be filtered by them on the timeline', async () => {
    const doc = await page('/entries/');
    const values = [...doc.querySelectorAll('[data-filter="about"] button[data-value]')].map((b) => b.getAttribute('data-value'));

    expect(values).toEqual(expect.arrayContaining(['project', 'prototype']));
  });

  it('link to the Project page from the Entry, by the Project’s name', async () => {
    const doc = await page('/entries/widget-counts/');
    const link = doc.querySelector('.entry-about a');

    expect(link?.getAttribute('href')).toBe('/projects/widget/');
    expect(text(link)).toBe('Widget');
  });

  it('link to the Prototype page from the timeline row, by the Prototype’s name', async () => {
    const doc = await page('/entries/');
    const row = [...doc.querySelectorAll('.row')].find((r) => text(r.querySelector('.ttl')) === 'The fast loop holds up');
    const link = row?.querySelector('.attach a');

    expect(link?.getAttribute('href')).toBe('/prototypes/fast-loop/');
    expect(text(link)).toBe('Fast loop');
  });
});

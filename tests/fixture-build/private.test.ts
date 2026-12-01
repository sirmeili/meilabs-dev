// Private Projects and Prototypes (#32): a full page marked "private repo",
// with nothing that links into the private repo.
import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string) {
  return (await buildFixture('private-projects-and-prototypes')).page(sitePath);
}

/** The details table as [key, value] pairs. */
function details(doc: Document) {
  return Object.fromEntries(
    [...doc.querySelectorAll('.spec .spec-row')].map((row) => [text(row.querySelector('.spec-key')), row.querySelector('.spec-val')]),
  );
}

/** Every href on the page that points into a GitHub repo. */
const repoLinks = (doc: Document, repo: string) =>
  [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!).filter((h) => h.includes(`github.com/${repo}`));

describe('a private Project page', () => {
  it('is built from the meilabs file fetched from its private repo', async () => {
    const doc = await page('/projects/secret-sauce/');
    const rows = details(doc);

    expect(text(doc.querySelector('h1'))).toBe('Secret sauce');
    expect(text(doc.querySelector('.page-lead'))).toBe('Work that lives in a private repo.');
    expect(rows['Live at']?.querySelector('a')?.getAttribute('href')).toBe('https://sauce.meilabs.dev');
  });

  it('is marked "private repo", with no repo link', async () => {
    const doc = await page('/projects/secret-sauce/');
    const rows = details(doc);

    expect(text(rows.Repo)).toBe('private repo');
    expect(rows.Repo?.querySelector('a')).toBeNull();
    expect(repoLinks(doc, 'sirmeili/secret-sauce')).toEqual([]);
  });
});

describe('a private item’s commit history', () => {
  it.each([
    ['/projects/secret-sauce/', 'SECRET-COMMIT-NEVER-SHOWN'],
    ['/prototypes/hidden-probe/', 'SECRET-PROBE-COMMIT-NEVER-SHOWN'],
  ])('isn’t shown on %s', async (sitePath, message) => {
    const doc = await page(sitePath);

    expect(doc.documentElement.outerHTML).not.toContain(message);
    expect(doc.querySelector('.item-history .history')).toBeNull();
  });
});

describe('an Entry citing a private commit', () => {
  it('leaves the private commit out of "Based on", and keeps the others', async () => {
    const doc = await page('/entries/sauce-notes/');
    const hrefs = [...doc.querySelectorAll('.sources li a')].map((a) => a.getAttribute('href'));

    expect(hrefs).toEqual(['https://github.com/sirmeili/open-tool/commit/def5678', 'https://example.com/article']);
    expect(repoLinks(doc, 'sirmeili/secret-sauce')).toEqual([]);
  });
});

describe('an Entry citing a commit in a private repo with no stub', () => {
  it('leaves the commit out of "Based on", going by GitHub’s word on the repo', async () => {
    const doc = await page('/entries/side-lab-notes/');
    const hrefs = [...doc.querySelectorAll('.sources li a')].map((a) => a.getAttribute('href'));

    expect(hrefs).toEqual(['https://github.com/sirmeili/open-tool/commit/def5678']);
    expect(repoLinks(doc, 'sirmeili/side-lab')).toEqual([]);
  });
});

describe('an Entry citing a commit in a repo the build can’t read', () => {
  it('fails the build, since it can’t tell whether the repo is private', async () => {
    const error = await expectBuildError('an-entry-citing-a-commit-in-an-unreadable-repo', 'source-repo-unreadable');

    expect(error.message).toContain('entries/2026-11-07-ghost-commit.md');
    expect(error.message).toContain('sirmeili/vanished');
  });
});

describe('a private Prototype page', () => {
  it('is marked "private repo", with no repo link, and takes stub fields over fetched ones', async () => {
    const doc = await page('/prototypes/hidden-probe/');
    const rows = details(doc);

    expect(text(doc.querySelector('h1'))).toBe('Hidden probe');
    expect(text(doc.querySelector('.page-lead'))).toBe("The stub's summary wins, even for a private repo.");
    expect(text(rows.Repo)).toBe('private repo');
    expect(repoLinks(doc, 'sirmeili/hidden-probe')).toEqual([]);
  });
});

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fixtureOutDir } from '../../scripts/build-fixture.ts';
import { buildFixture } from '../support/fixture-build.ts';

// The `site` fixture has one draft, "Secret plans not ready yet", dated after
// every published Entry, so it would top every list if it leaked.
const DRAFT_TITLE = 'Secret plans not ready yet';

describe('a draft Entry', () => {
  it('has no page', async () => {
    const build = await buildFixture('site');

    await expect(build.page('/entries/secret-plans/')).rejects.toThrow('ENOENT');
  });

  it('appears on no page of the built site, in no list or count', async () => {
    const build = await buildFixture('site');
    expect(build.passed).toBe(true);
    const outDir = fixtureOutDir('site');
    const htmlFiles = (await readdir(outDir, { recursive: true })).filter((f) => f.endsWith('.html'));
    expect(htmlFiles).toContain(path.join('entries', 'index.html'));

    for (const file of htmlFiles) {
      const html = await readFile(path.join(outDir, file), 'utf8');
      expect(html, file).not.toContain(DRAFT_TITLE);
      expect(html, file).not.toContain('secret-plans');
    }
  });

  it('is left out of the timeline count', async () => {
    const page = await (await buildFixture('site')).page('/entries/');

    expect(page.querySelector('.entry-count')?.textContent).toBe('7 ENTRIES');
  });
});

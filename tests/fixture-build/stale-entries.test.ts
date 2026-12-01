import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// Astro caches loaded content between builds. A build from a content root
// with an empty entries/ folder must not publish Entries from the last build.
// (Own file: each test file starts with no builds cached, so `site` really
// is built right before the empty case.)
describe('a build with an empty entries folder', () => {
  it('publishes no Entries, even right after a build that had some', async () => {
    expect((await buildFixture('site')).passed).toBe(true);
    const build = await buildFixture('an-empty-entries-folder');
    const home = await build.page('/');
    const timeline = await build.page('/entries/');

    expect(home.querySelector('#recent-entries')).toBeNull();
    expect(timeline.querySelector('.entry-count')?.textContent).toBe('0 ENTRIES');
  });
});

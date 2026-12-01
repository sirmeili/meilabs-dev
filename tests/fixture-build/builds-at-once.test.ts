// Two test runs in one checkout (two terminals, or an agent next to the Owner)
// build the same fixture cases at the same time. Each run builds into its own
// folder, with its own Astro cache, so one build never empties the folder the
// other is reading pages from. Both still write <repo>/.astro/, so they take
// turns through a lock instead of racing on it.
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_BUILDS_DIR, fixtureOutDir, runFixtureBuild } from '../../scripts/build-fixture.ts';

const folders: string[] = [];
afterAll(() => Promise.all(folders.map((f) => rm(f, { recursive: true, force: true }))));

describe('fixture builds running at once', () => {
  it('each build the same case into their own folder, and both are whole', async () => {
    // Astro builds only into a folder inside the repo, so each run's folder is under .fixture-builds/.
    await mkdir(DEFAULT_BUILDS_DIR, { recursive: true });
    const [a, b] = await Promise.all([1, 2].map(() => mkdtemp(path.join(DEFAULT_BUILDS_DIR, '.at-once-'))));
    folders.push(a, b);

    const runs = await Promise.all([runFixtureBuild('three-entries', { buildsDir: a }), runFixtureBuild('three-entries', { buildsDir: b })]);

    for (const [i, dir] of [a, b].entries()) {
      expect(runs[i].exitCode, runs[i].output).toBe(0);
      expect(fixtureOutDir('three-entries', dir)).toBe(path.join(dir, 'three-entries'));
      const entries = await readFile(path.join(dir, 'three-entries', 'entries', 'index.html'), 'utf8');
      expect(entries).toContain('<h1');
    }
  });
});

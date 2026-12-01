// Vitest global setup: one folder per test run for its fixture builds (their
// output, git-history content roots and Astro caches), removed when the run
// ends. Two runs in one checkout then never share an output folder or a cache.
// It sits under .fixture-builds/ because Astro builds only into a folder
// inside the repo.
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { DEFAULT_BUILDS_DIR } from '../../scripts/build-fixture.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    fixtureBuildsDir: string;
  }
}

export default async function setup(project: TestProject) {
  await mkdir(DEFAULT_BUILDS_DIR, { recursive: true });
  const dir = await mkdtemp(path.join(DEFAULT_BUILDS_DIR, '.run-'));
  project.provide('fixtureBuildsDir', dir);
  return () => rm(dir, { recursive: true, force: true });
}

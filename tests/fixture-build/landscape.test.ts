import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { fixtureOutDir } from '../../scripts/build-fixture.ts';
import { buildFixture, expectBuildError } from '../support/fixture-build.ts';

async function filesUnder(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, item.name);
    if (item.isDirectory()) found.push(...(await filesUnder(p)));
    else found.push(p);
  }
  return found;
}

// The `site` fixture: agentic-engineering has a well-formed LANDSCAPE.md,
// languages has none.
describe('a Track’s Landscape', () => {
  it('builds cleanly when well-formed, and a Track without one builds cleanly too', async () => {
    const build = await buildFixture('site');

    expect(build.passed).toBe(true);
    expect(build.errors).toEqual([]);
    expect(build.warnings).toEqual([]);
  });

  it('is never shown on the site', async () => {
    const build = await buildFixture('site');
    expect(build.passed).toBe(true);
    const files = await filesUnder(fixtureOutDir('site'));

    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((f) => /landscape/i.test(path.basename(f)))).toEqual([]);
    for (const file of files) {
      expect(await readFile(file, 'utf8'), file).not.toContain('LANDSCAPE-NEVER-SHOWN');
    }
  });

  it('fails the build on a Region slug with no heading anchor', async () => {
    const error = await expectBuildError('a-region-without-an-anchor', 'region-anchor-missing');

    expect(error.message).toContain('learning/agentic-engineering/LANDSCAPE.md');
    expect(error.message).toContain('"agent-memory"');
    expect(error.message).not.toContain('"evals"');
  });

  it('fails the build when its `curated` date isn’t a date', async () => {
    const error = await expectBuildError('a-landscape-with-a-bad-curated-date', 'bad-landscape-file');

    expect(error.message).toContain('learning/agentic-engineering/LANDSCAPE.md');
    expect(error.message).toContain('curated');
    expect(error.message).toContain('"last spring"');
  });
});

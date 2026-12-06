// A build given its folders relative to the repo root, or not given them at
// all (the content root defaults to the repo root), reads them from the repo
// root in the pages too, not only in the build rules. A page's code is bundled
// into the build output, so a folder worked out from where that code sits
// would land inside the build output, find no Stubs and build no Project page.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { fixtureOutDir, runFixtureBuild } from '../../scripts/build-fixture.ts';

describe('a build given its folders relative to the repo root', () => {
  it('builds a page for each Stub in the content root', async () => {
    const buildsDir = path.join(inject('fixtureBuildsDir'), 'relative');
    const run = await runFixtureBuild('projects-and-prototypes', { buildsDir, relativePaths: true });

    expect(run.exitCode, run.output).toBe(0);
    const widget = await readFile(path.join(fixtureOutDir('projects-and-prototypes', buildsDir), 'projects', 'widget', 'index.html'), 'utf8');
    expect(widget).toContain('A small widget that counts things.');
  });
});

// A build given its folders relative to the repo root reads them from the repo
// root in the pages too, not only in the build rules. A page's code is bundled
// into the build output, so a folder worked out from where that code sits
// would land inside the build output, find no Stubs and build no Project page
// or Projects list entry. (An unset content root defaults to the repo root and
// is pinned the same way, but building it needs the real content and live
// GitHub, so it isn't built here.)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, inject, it } from 'vitest';
import { fixtureOutDir, runFixtureBuild } from '../../scripts/build-fixture.ts';

describe('a build given its folders relative to the repo root', () => {
  it('builds a page for each Stub in the content root, and lists it', async () => {
    const buildsDir = path.join(inject('fixtureBuildsDir'), 'relative');
    const run = await runFixtureBuild('projects-and-prototypes', { buildsDir, relativePaths: true });

    expect(run.exitCode, run.output).toBe(0);
    const outDir = fixtureOutDir('projects-and-prototypes', buildsDir);
    const widget = await readFile(path.join(outDir, 'projects', 'widget', 'index.html'), 'utf8');
    expect(widget).toContain('A small widget that counts things.');
    const projects = await readFile(path.join(outDir, 'projects', 'index.html'), 'utf8');
    expect(projects).toContain('href="/projects/widget/"');
  });
});

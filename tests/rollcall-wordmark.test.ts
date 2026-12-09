// RollCall's real Wordmark (#85), in this repo's own content, not a fixture.
// The build rules run over this working tree's projects/ folder. RollCall's
// meilabs file comes from the project-pages fixture's copy of its repo, since
// the live build reads it from GitHub; only the Wordmark's findings are looked
// at here, as the rest depend on the repo, not on this branch.
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { repoRoot } from '../src/config.ts';
import { createGitHubSource } from '../src/github/index.ts';
import { projectRules } from '../src/build-rules/projects.ts';
import { readProjectImage } from '../src/projects/images.ts';
import { wordmarkMarkup } from '../src/projects/wordmark.ts';

const WORDMARK_RULES = new Set(['missing-image', 'invalid-wordmark', 'unsafe-wordmark', 'wordmark-fixed-colours', 'private-repo-leak']);

describe("RollCall's Wordmark", () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'meilabs-rollcall-wordmark-'));
    await cp(
      path.join(repoRoot, 'tests/fixtures/project-pages/github/repos/sirmeili/rollcall'),
      path.join(dir, 'repos/sirmeili/rollcall'),
      { recursive: true },
    );
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("is named in RollCall's Stub", async () => {
    const stub = parseYaml(await readFile(path.join(repoRoot, 'projects/rollcall.yaml'), 'utf8')) as { page: { wordmark?: string } };

    expect(stub.page.wordmark).toBe('wordmark.svg');
  });

  it('builds with no Wordmark error or warning', async () => {
    const { errors = [], warnings = [] } = await projectRules({
      contentRoot: repoRoot,
      github: createGitHubSource({ kind: 'fixture', dir }),
    });
    const aboutWordmark = [...errors, ...warnings].filter((f) => WORDMARK_RULES.has(f.rule) && /wordmark/i.test(f.message));

    expect(errors.map((e) => e.rule)).not.toContain('project-load');
    expect(aboutWordmark).toEqual([]);
  });

  it('reads as "RollCall" to assistive tech in the hero heading', async () => {
    const svg = (await readProjectImage(repoRoot, 'rollcall', 'wordmark.svg')).toString('utf8');
    const markup = wordmarkMarkup(svg, 'RollCall');

    expect(markup).toMatch(/^<svg[^>]*\brole="img"/);
    expect(markup).toMatch(/^<svg[^>]*\baria-label="RollCall"/);
  });
});

// This repo's own meilabs file (spec story 69): it holds only `skills:`, so
// its Repo skills appear without meilabs becoming a Project. The build reads
// it through the GitHub source like any repo's (see tests/fixture-build/repo-skills.test.ts).
//
// The live build reads this repo from GitHub's default branch, so the second
// test serves this working tree through the fixture GitHub source instead:
// what it finds here is what the build finds once this branch is merged.
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { repoRoot, SITE_REPO } from '../src/config.ts';
import { createGitHubSource } from '../src/github/index.ts';
import { findRepoSkills } from '../src/skills/discover.ts';
import { parseSkillsMeta } from '../src/skills/model.ts';

describe("this repo's meilabs.yaml", () => {
  it('exists and holds only a `skills:` map', async () => {
    const source = await readFile(path.join(repoRoot, 'meilabs.yaml'), 'utf8');
    const doc = parseYaml(source) as Record<string, unknown>;

    expect(Object.keys(doc)).toEqual(['skills']);
    expect(doc.skills === null || (typeof doc.skills === 'object' && !Array.isArray(doc.skills))).toBe(true);
    expect(() => parseSkillsMeta(source)).not.toThrow();
  });

  describe('read the way the build reads it', () => {
    const site = `${SITE_REPO.owner}/${SITE_REPO.repo}`;
    let dir: string;

    beforeAll(async () => {
      dir = await mkdtemp(path.join(os.tmpdir(), 'meilabs-site-skills-'));
      const repo = path.join(dir, 'repos', SITE_REPO.owner, SITE_REPO.repo);
      await mkdir(repo, { recursive: true });
      await writeFile(path.join(repo, 'repo.json'), '{ "visibility": "public" }');
      await symlink(repoRoot, path.join(repo, 'files'));
    });

    afterAll(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it('lists every folder under .claude/skills/, so the build warns about none', async () => {
      const found = await findRepoSkills(createGitHubSource({ kind: 'fixture', dir }), { repo: site });

      expect(found.unlisted).toEqual([]);
    });

    it('shows /journal as a Repo skill', async () => {
      const found = await findRepoSkills(createGitHubSource({ kind: 'fixture', dir }), { repo: site });
      const journal = found.skills.find((s) => s.id === 'journal');

      expect(journal?.home).toEqual({ kind: 'repo', repo: site, visibility: 'public' });
      expect(journal?.body).toContain('# /journal');
    });

    it('shows /project-page as a Repo skill', async () => {
      const found = await findRepoSkills(createGitHubSource({ kind: 'fixture', dir }), { repo: site });
      const projectPage = found.skills.find((s) => s.id === 'project-page');

      expect(projectPage?.home).toEqual({ kind: 'repo', repo: site, visibility: 'public' });
      expect(projectPage?.body).toContain('# /project-page');
    });
  });
});

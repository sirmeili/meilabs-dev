import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError, expectBuildWarning } from '../support/fixture-build.ts';

describe('Skill build rules', () => {
  it('warn about a Skill with no "Came from" link, and still build it', async () => {
    const warning = await expectBuildWarning('a-skill-without-came-from', 'skill-without-came-from');

    expect(warning.message).toContain('rootless');
    const build = await buildFixture('a-skill-without-came-from');
    expect(build.warnings.map((w) => w.message).join('\n')).not.toContain('with-roots');
    expect((await build.page('/skills/rootless/')).querySelector('h1')?.textContent).toBe('rootless');
  });

  it('fail the build on a `skill` Source naming a Skill that doesn’t exist, and only that one', async () => {
    const error = await expectBuildError('an-entry-citing-a-missing-skill', 'broken-ref', 'skill: no-such-skill');

    expect(error.message).toContain('2026-11-09-skill-notes.md');
    const build = await buildFixture('an-entry-citing-a-missing-skill');
    expect(build.errors).toHaveLength(1);
  });

  it('fail the build when two Skills share a folder name (one page address), naming both homes', async () => {
    const error = await expectBuildError('two-skills-with-one-folder-name', 'duplicate-skill', '"tidy"');

    expect(error.message).toContain('sirmeili/meiskills');
    expect(error.message).toContain('sirmeili/widget');
  });

  it('fail the build when a private Repo skill links into its own repo', async () => {
    const error = await expectBuildError('a-private-repo-skill-linking-into-its-own-repo', 'private-repo-leak', 'SKILL.md');

    // CI logs are public: the message names the repo, never the skill folder or the link.
    expect(error.message).toContain('sirmeili/probe');
    expect(error.message).not.toContain('leaky');
    expect(error.message).not.toContain('https://github.com/sirmeili/probe/blob/main/README.md');
  });

  it('fail the build when meiskills can’t be read, rather than publish no Skills', async () => {
    const error = await expectBuildError('an-unreadable-meiskills', 'meiskills-unreadable');

    expect(error.message).toContain('sirmeili/meiskills');
  });

  it('fail the build when meiskills has no marketplace.json, rather than publish no Skills', async () => {
    const error = await expectBuildError('a-meiskills-without-a-marketplace', 'meiskills-unreadable');

    expect(error.message).toContain('.claude-plugin/marketplace.json');
  });
});

describe('Skill build messages about a private repo', () => {
  const CASE = 'private-repo-skills-in-build-messages';

  it('fail the build when a private Repo skill’s "Came from" links into its own repo', async () => {
    const error = await expectBuildError(CASE, 'private-repo-leak', 'came-from');

    expect(error.message).toContain('sirmeili/vault');
  });

  it('still report every rule, naming the repo but no skill folder in it (CI logs are public)', async () => {
    const build = await buildFixture(CASE);
    const lines = [...build.errors, ...build.warnings];

    expect(lines.map((l) => l.rule)).toEqual(
      expect.arrayContaining(['duplicate-skill', 'private-repo-leak', 'skill-without-came-from', 'unlisted-repo-skill']),
    );
    for (const line of lines) expect(line.message).toContain('sirmeili/vault');
    expect(build.output).not.toMatch(/hushed-(rootless|leaky-came-from|unlisted)/);
    expect(build.output).not.toContain('github.com/sirmeili/vault');
  });
});

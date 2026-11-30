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
});

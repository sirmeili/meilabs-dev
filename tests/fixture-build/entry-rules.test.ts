import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError } from '../support/fixture-build.ts';

describe('Entry build rules', () => {
  it('fail the build when an Entry’s filename date and `date` differ', async () => {
    const error = await expectBuildError('an-entry-dated-unlike-its-filename', 'entry-date-mismatch');

    expect(error.message).toContain('2026-11-05-late-night.md');
    expect(error.message).toContain('2026-11-06');
  });

  it('fail the build on an `about:` ref to an item that doesn’t exist', async () => {
    const error = await expectBuildError('an-entry-about-a-missing-project', 'broken-ref');

    expect(error.message).toContain('2026-11-07-widget-notes.md');
    expect(error.message).toContain('project: widget');
  });

  it('only warn about a draft’s `about:` ref to an item that doesn’t exist yet', async () => {
    const build = await buildFixture('a-draft-about-a-missing-project');

    expect(build.passed).toBe(true);
    expect(build.errors).toEqual([]);
    expect(build.warnings).toEqual([
      { rule: 'pending-ref', message: expect.stringMatching(/2026-11-07-widget-notes\.md[\s\S]*project: widget/) },
    ]);
  });

  it('fail the build on a draft’s Source that doesn’t exist', async () => {
    const error = await expectBuildError('a-draft-with-a-missing-source', 'broken-ref');

    expect(error.message).toContain('2026-11-08-based-on-a-ghost.md');
    expect(error.message).toContain('course: no-such-course');
  });

  it('fail the build on each broken Source, and only those', async () => {
    await expectBuildError('an-entry-with-broken-sources', 'broken-ref', 'commit: not-a-commit-ref');
    await expectBuildError('an-entry-with-broken-sources', 'broken-ref', 'course: anthropic-prompt-engineering');
    await expectBuildError('an-entry-with-broken-sources', 'broken-ref', 'url: https://example.com/no-title');

    const build = await buildFixture('an-entry-with-broken-sources');
    expect(build.errors.map((e) => e.rule)).toEqual(['broken-ref', 'broken-ref', 'broken-ref']);
  });
});

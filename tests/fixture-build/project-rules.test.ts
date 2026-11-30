// Build rules for Projects and Prototypes (#31).
import { describe, expect, it } from 'vitest';
import { expectBuildError } from '../support/fixture-build.ts';

describe('Project and Prototype build rules', () => {
  it('fails the build when a stubbed repo has no meilabs file', async () => {
    const error = await expectBuildError('a-stub-whose-repo-has-no-meilabs-file', 'missing-meilabs-file');

    expect(error.message).toContain('projects/bare.yaml');
    expect(error.message).toContain('sirmeili/bare');
  });

  it('fails the build when a Project grew from a Prototype that doesn’t exist', async () => {
    const error = await expectBuildError('a-project-grown-from-a-missing-prototype', 'broken-ref');

    expect(error.message).toContain('nowhere');
  });
});

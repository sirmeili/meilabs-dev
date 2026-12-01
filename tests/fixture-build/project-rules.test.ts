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

describe('private repo build rules (#32)', () => {
  it('fails the build when GitHub says a repo is private but its stub lacks `private: true`', async () => {
    const error = await expectBuildError('a-private-stub-without-private-true', 'visibility-mismatch');

    expect(error.message).toContain('projects/hush.yaml');
    expect(error.message).toContain('sirmeili/hush');
    expect(error.message).toContain('private: true');
  });

  it('fails the build when the token can’t read a private repo', async () => {
    const error = await expectBuildError('an-unreadable-private-repo', 'repo-unreadable');

    expect(error.message).toContain('projects/locked.yaml');
    expect(error.message).toContain('sirmeili/locked');
    expect(error.message).toContain('token');
  });

  it('fails the build when a private item links into its own repo', async () => {
    const error = await expectBuildError('a-private-item-linking-into-its-own-repo', 'private-repo-leak');

    expect(error.message).toContain('prototypes/leaky.yaml');
    expect(error.message).toContain('summary');
    // The link is in the private repo's meilabs file, and CI logs are public: it isn't quoted.
    expect(error.message).toContain('meilabs.yaml');
    expect(error.message).not.toContain('https://github.com/sirmeili/leaky/issues/3');
  });
});

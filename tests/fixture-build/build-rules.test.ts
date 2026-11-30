import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError, expectBuildWarning } from '../support/fixture-build.ts';

describe('build rules', () => {
  it('pass a fixture with good content, with no errors or warnings', async () => {
    const build = await buildFixture('site');

    expect(build.passed).toBe(true);
    expect(build.errors).toEqual([]);
    expect(build.warnings).toEqual([]);
  });

  it('fail the build, naming the rule, when the content root is missing', async () => {
    const error = await expectBuildError('a-missing-content-root', 'content-root-missing');

    expect(error.message).toContain('a-missing-content-root/content');
  });
});

describe('the fixture build harness', () => {
  it('fails a test that expects a build error when the build passes instead', async () => {
    await expect(expectBuildError('site', 'content-root-missing')).rejects.toThrow(
      'expected fixture "site" to fail with error "content-root-missing", but the build passed',
    );
  });

  it('fails a test that expects a warning the build never printed', async () => {
    await expect(expectBuildWarning('site', 'some-warning')).rejects.toThrow(
      'expected fixture "site" to warn "some-warning"',
    );
  });

  it('fails a test that expects a warning when the build fails instead', async () => {
    await expect(expectBuildWarning('a-missing-content-root', 'some-warning')).rejects.toThrow(
      'but the build failed',
    );
  });
});

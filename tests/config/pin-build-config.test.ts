// Pinning writes every folder setting back as an absolute path, so code that
// reads the settings again from somewhere else gets the same folders.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pinBuildConfig, readBuildConfig, repoRoot } from '../../src/config.ts';

describe('pinBuildConfig', () => {
  it('leaves every folder setting absolute, and reading it back gives the same config', () => {
    const env: NodeJS.ProcessEnv = {
      MEILABS_CONTENT_ROOT: 'tests/fixtures/site/content',
      MEILABS_OUT_DIR: 'out',
      MEILABS_CACHE_DIR: 'cache',
      MEILABS_GITHUB_SOURCE: 'fixture',
      MEILABS_GITHUB_FIXTURES: 'tests/fixtures/site/github',
    };
    const before = readBuildConfig(env);

    pinBuildConfig(env);

    for (const name of ['MEILABS_CONTENT_ROOT', 'MEILABS_OUT_DIR', 'MEILABS_CACHE_DIR', 'MEILABS_GITHUB_FIXTURES']) {
      expect(path.isAbsolute(env[name]!), name).toBe(true);
    }
    expect(readBuildConfig(env)).toEqual(before);
  });

  it('pins the defaults too, and leaves an unset cache folder unset', () => {
    const env: NodeJS.ProcessEnv = {};

    pinBuildConfig(env);

    expect(env.MEILABS_CONTENT_ROOT).toBe(repoRoot);
    expect(env.MEILABS_OUT_DIR).toBe(path.join(repoRoot, 'dist'));
    expect(env).not.toHaveProperty('MEILABS_CACHE_DIR');
    expect(env).not.toHaveProperty('MEILABS_GITHUB_FIXTURES');
  });
});

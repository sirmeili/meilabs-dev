// The GitHub source. Nothing outside src/github/ talks to GitHub: ask
// createGitHubSource(readBuildConfig().github) for one and use its calls.
import type { GitHubSourceSetting } from '../config.ts';
import { createFixtureGitHubSource } from './fixture.ts';
import { createLiveGitHubSource } from './live.ts';
import type { GitHubSource } from './types.ts';

export * from './types.ts';

export function createGitHubSource(setting: GitHubSourceSetting): GitHubSource {
  return setting.kind === 'fixture'
    ? createFixtureGitHubSource(setting.dir)
    : createLiveGitHubSource({ token: setting.token, privateToken: setting.privateToken });
}

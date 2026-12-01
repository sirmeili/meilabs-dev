// The branches this site's PRs, open or closed, came from: start.ts joins no
// batch that has a PR. GitHub is reached only through the site's GitHub
// source, set up as the build sets it up; with the live source and no
// GITHUB_TOKEN, the `gh` login's token is used.
import { readBuildConfig, SITE_REPO } from '../../../../src/config.ts';
import { useGhLoginToken } from '../../../../src/github/gh-login.ts';
import { createGitHubSource } from '../../../../src/github/index.ts';

export async function prBranches(): Promise<Set<string>> {
  const env = { ...process.env };
  useGhLoginToken(env);
  const github = createGitHubSource(readBuildConfig(env).github);
  const pulls = await github.listPullRequests(`${SITE_REPO.owner}/${SITE_REPO.repo}`, { state: 'all' });
  return new Set(pulls.map((p) => p.headRef));
}

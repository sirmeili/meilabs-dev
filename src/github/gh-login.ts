// Local runs (the content check, /journal's helpers) use the Owner's `gh`
// login when no token is set, as the local real build does with
// GITHUB_TOKEN=$(gh auth token).
import { execFileSync } from 'node:child_process';

/** The `gh` login's token, or undefined when gh isn't installed or logged in. */
function ghToken(): string | undefined {
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined;
  } catch {
    return undefined;
  }
}

/**
 * With the live GitHub source (the default) and no GITHUB_TOKEN in `env`, sets
 * env.GITHUB_TOKEN to the `gh` login's token, when there is one.
 */
export function useGhLoginToken(env: NodeJS.ProcessEnv): void {
  if ((env.MEILABS_GITHUB_SOURCE ?? 'live') !== 'live' || env.GITHUB_TOKEN) return;
  const token = ghToken();
  if (token) env.GITHUB_TOKEN = token;
}

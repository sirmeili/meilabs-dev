// Build settings, read from the environment. Every other module asks here
// rather than reading process.env itself.
//
//   MEILABS_CONTENT_ROOT     where Entries, Courses, Track folders and stubs live
//                            (default: the repo root)
//   MEILABS_GITHUB_SOURCE    "live" (default) or "fixture"
//   MEILABS_GITHUB_FIXTURES  folder the fixture GitHub source serves from
//   GITHUB_TOKEN             live source: token for this repo's issues (issues: read)
//   MEILABS_PRIVATE_TOKEN    live source: fine-grained read-only token for private repos
//   MEILABS_OUT_DIR          where the built site goes (default: dist)
//   MEILABS_CACHE_DIR        Astro's cache folder (default: Astro's own), so
//                            builds running at once don't share one
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Right only where this file runs unbundled (astro.config.ts, scripts,
// tests). In a page's bundled code import.meta.url points inside the build
// output, so astro.config.ts pins the settings with pinBuildConfig first.
export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The repo this site is built from, where Suggestions are filed. */
export const SITE_REPO = { owner: 'sirmeili', repo: 'meilabs-dev' } as const;

export type GitHubSourceSetting =
  | { kind: 'live'; token?: string; privateToken?: string }
  | { kind: 'fixture'; dir: string };

export interface BuildConfig {
  contentRoot: string;
  outDir: string;
  /** Astro's cacheDir; undefined leaves Astro's default. */
  cacheDir?: string;
  github: GitHubSourceSetting;
}

export function readBuildConfig(env: NodeJS.ProcessEnv = process.env): BuildConfig {
  const fromRepo = (p: string) => path.resolve(repoRoot, p);
  const source = env.MEILABS_GITHUB_SOURCE ?? 'live';
  let github: GitHubSourceSetting;
  if (source === 'fixture') {
    if (!env.MEILABS_GITHUB_FIXTURES) {
      throw new Error('MEILABS_GITHUB_SOURCE=fixture needs MEILABS_GITHUB_FIXTURES set to a folder');
    }
    github = { kind: 'fixture', dir: fromRepo(env.MEILABS_GITHUB_FIXTURES) };
  } else if (source === 'live') {
    github = { kind: 'live', token: env.GITHUB_TOKEN || undefined, privateToken: env.MEILABS_PRIVATE_TOKEN || undefined };
  } else {
    throw new Error(`MEILABS_GITHUB_SOURCE must be "live" or "fixture", not "${source}"`);
  }
  return {
    contentRoot: fromRepo(env.MEILABS_CONTENT_ROOT ?? '.'),
    outDir: fromRepo(env.MEILABS_OUT_DIR ?? 'dist'),
    cacheDir: env.MEILABS_CACHE_DIR ? fromRepo(env.MEILABS_CACHE_DIR) : undefined,
    github,
  };
}

/**
 * Writes the settings back into the environment as absolute paths, the
 * defaults included, so a later readBuildConfig gets the same folders
 * wherever its code sits. Astro's config calls it before any page runs.
 */
export function pinBuildConfig(config: BuildConfig, env: NodeJS.ProcessEnv = process.env): void {
  env.MEILABS_CONTENT_ROOT = config.contentRoot;
  env.MEILABS_OUT_DIR = config.outDir;
  if (config.cacheDir) env.MEILABS_CACHE_DIR = config.cacheDir;
  if (config.github.kind === 'fixture') env.MEILABS_GITHUB_FIXTURES = config.github.dir;
}

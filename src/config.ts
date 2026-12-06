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

/**
 * The settings that name a folder, each with its environment variable and
 * default (relative to the repo root; none means unset). Reading resolves
 * these and pinning writes them back, so a folder setting added here is
 * pinned too.
 */
const PATH_SETTINGS = {
  contentRoot: { env: 'MEILABS_CONTENT_ROOT', default: '.' },
  outDir: { env: 'MEILABS_OUT_DIR', default: 'dist' },
  cacheDir: { env: 'MEILABS_CACHE_DIR' },
  githubFixtures: { env: 'MEILABS_GITHUB_FIXTURES' },
} as const satisfies Record<string, { env: string; default?: string }>;

type PathSetting = keyof typeof PATH_SETTINGS;

/** Each folder setting as an absolute path, or undefined when unset with no default. */
function readPaths(env: NodeJS.ProcessEnv): Record<PathSetting, string | undefined> {
  const entries = Object.entries(PATH_SETTINGS).map(([key, setting]) => {
    const raw = env[setting.env];
    // As before: a setting with a default takes any value given; one without
    // counts an empty value as unset.
    const given = 'default' in setting ? (raw ?? setting.default) : raw || undefined;
    return [key, given === undefined ? undefined : path.resolve(repoRoot, given)];
  });
  return Object.fromEntries(entries) as Record<PathSetting, string | undefined>;
}

export function readBuildConfig(env: NodeJS.ProcessEnv = process.env): BuildConfig {
  const paths = readPaths(env);
  const source = env.MEILABS_GITHUB_SOURCE ?? 'live';
  let github: GitHubSourceSetting;
  if (source === 'fixture') {
    if (!paths.githubFixtures) {
      throw new Error('MEILABS_GITHUB_SOURCE=fixture needs MEILABS_GITHUB_FIXTURES set to a folder');
    }
    github = { kind: 'fixture', dir: paths.githubFixtures };
  } else if (source === 'live') {
    github = { kind: 'live', token: env.GITHUB_TOKEN || undefined, privateToken: env.MEILABS_PRIVATE_TOKEN || undefined };
  } else {
    throw new Error(`MEILABS_GITHUB_SOURCE must be "live" or "fixture", not "${source}"`);
  }
  return {
    contentRoot: paths.contentRoot!,
    outDir: paths.outDir!,
    cacheDir: paths.cacheDir,
    github,
  };
}

/**
 * Writes every folder setting back into the environment as an absolute path,
 * the defaults included, so a later readBuildConfig gets the same folders
 * wherever its code sits. Astro's config calls it before any page runs.
 */
export function pinBuildConfig(env: NodeJS.ProcessEnv = process.env): void {
  const paths = readPaths(env);
  for (const key of Object.keys(PATH_SETTINGS) as PathSetting[]) {
    const value = paths[key];
    if (value !== undefined) env[PATH_SETTINGS[key].env] = value;
  }
}

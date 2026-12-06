// Builds the site from one fixture case, the way a deploy builds it, but with
// the fixture GitHub source and no secrets.
//
//   node scripts/build-fixture.ts <case>    (default case: site)
//
// A fixture case is a folder under tests/fixtures/<case>/ with:
//   content/  the content root (Entries, Courses, Track folders, stubs)
//   github/   what the fixture GitHub source serves (see src/github/fixture.ts)
//   git-history.json  optional: the content root's git history, for what the
//             site dates from git (Track start dates, Learning record dates).
//             A list of commits, oldest first: [{"date": ISO, "paths": [...]}],
//             each path relative to content/ (a file or a folder). With it, the
//             build copies content/ to <builds>/.content/<case>/, makes
//             those commits there with those dates, and builds from the copy.
//             Files no commit names stay uncommitted (no git date).
// The built site lands in <builds>/<case>/, where <builds> is .fixture-builds/
// by default. A caller can pass its own builds folder (the tests do, one per
// run), which then also holds Astro's cache, so builds running at once never
// share an output folder or a cache. Astro still writes <repo>/.astro/ on every
// build (it always sits under the project root), so builds in one checkout take
// turns through a lock: <repo>/.fixture-builds/.build-lock/.
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Where builds go unless a caller names its own folder: what the browser tests serve. */
export const DEFAULT_BUILDS_DIR = path.join(repoRoot, '.fixture-builds');

export function fixtureOutDir(caseName: string, buildsDir = DEFAULT_BUILDS_DIR): string {
  return path.join(buildsDir, caseName);
}

const caseDirOf = (caseName: string) => path.join(repoRoot, 'tests', 'fixtures', caseName);
const historyFileOf = (caseName: string) => path.join(caseDirOf(caseName), 'git-history.json');

/** The content root a fixture case builds from: its content/ folder, or the git copy of it. */
export function fixtureContentRoot(caseName: string, buildsDir = DEFAULT_BUILDS_DIR): string {
  return existsSync(historyFileOf(caseName)) ? path.join(buildsDir, '.content', caseName) : path.join(caseDirOf(caseName), 'content');
}

interface HistoryCommit {
  date: string;
  paths: string[];
  message?: string;
}

/** For a case with git-history.json: copy its content into a fresh git repo with that history. */
async function prepareContentRoot(caseName: string, buildsDir: string): Promise<void> {
  const historyFile = historyFileOf(caseName);
  if (!existsSync(historyFile)) return;
  const history = JSON.parse(await readFile(historyFile, 'utf8')) as HistoryCommit[];
  const root = fixtureContentRoot(caseName, buildsDir);
  await rm(root, { recursive: true, force: true });
  await cp(path.join(caseDirOf(caseName), 'content'), root, { recursive: true });
  const git = (args: string[], env: NodeJS.ProcessEnv = {}) =>
    execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', ...args], {
      cwd: root,
      // Not the meilabs repo's git, even when run from a git hook.
      env: { ...process.env, GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined, ...env },
      stdio: 'pipe',
    });
  git(['init', '-q', '-b', 'main']);
  for (const [i, commit] of history.entries()) {
    git(['add', '--', ...commit.paths]);
    git(['commit', '-q', '-m', commit.message ?? `fixture commit ${i + 1}`], {
      GIT_AUTHOR_DATE: commit.date,
      GIT_COMMITTER_DATE: commit.date,
    });
  }
}

export interface FixtureBuildOptions {
  echo?: boolean;
  buildsDir?: string;
  /**
   * Give the build its folders relative to the repo root, as an Owner's
   * shell would, rather than absolute.
   */
  relativePaths?: boolean;
}

export function fixtureEnv(
  caseName: string,
  { buildsDir = DEFAULT_BUILDS_DIR, relativePaths = false }: Pick<FixtureBuildOptions, 'buildsDir' | 'relativePaths'> = {},
): NodeJS.ProcessEnv {
  const caseDir = caseDirOf(caseName);
  const asGiven = (p: string) => (relativePaths ? path.relative(repoRoot, p) : p);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MEILABS_CONTENT_ROOT: asGiven(fixtureContentRoot(caseName, buildsDir)),
    MEILABS_GITHUB_SOURCE: 'fixture',
    MEILABS_GITHUB_FIXTURES: asGiven(path.join(caseDir, 'github')),
    MEILABS_OUT_DIR: asGiven(fixtureOutDir(caseName, buildsDir)),
    ASTRO_TELEMETRY_DISABLED: '1',
  };
  // A folder of the caller's own gets its own Astro cache too.
  if (buildsDir === DEFAULT_BUILDS_DIR) delete env.MEILABS_CACHE_DIR;
  else env.MEILABS_CACHE_DIR = asGiven(path.join(buildsDir, '.astro-cache', caseName));
  // A fixture build never sees a token, like a fork PR.
  delete env.GITHUB_TOKEN;
  delete env.MEILABS_PRIVATE_TOKEN;
  return env;
}

export interface FixtureBuildRun {
  exitCode: number;
  output: string;
}

const BUILD_LOCK = path.join(DEFAULT_BUILDS_DIR, '.build-lock');

/** Whether a process with this pid is still running. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * Waits for the checkout's build lock (a folder, made atomically) and returns
 * its release. A lock left by a process that's gone is taken over.
 */
async function takeBuildLock(): Promise<() => Promise<void>> {
  await mkdir(DEFAULT_BUILDS_DIR, { recursive: true });
  for (;;) {
    try {
      await mkdir(BUILD_LOCK);
      await writeFile(path.join(BUILD_LOCK, 'pid'), String(process.pid));
      return () => rm(BUILD_LOCK, { recursive: true, force: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      const holder = Number(await readFile(path.join(BUILD_LOCK, 'pid'), 'utf8').catch(() => ''));
      if (holder && !alive(holder)) await rm(BUILD_LOCK, { recursive: true, force: true });
      else await new Promise((r) => setTimeout(r, 100));
    }
  }
}

export async function runFixtureBuild(caseName: string, opts: FixtureBuildOptions = {}): Promise<FixtureBuildRun> {
  const buildsDir = opts.buildsDir ?? DEFAULT_BUILDS_DIR;
  const release = await takeBuildLock();
  try {
    await prepareContentRoot(caseName, buildsDir);
    return await astroBuild(fixtureEnv(caseName, { buildsDir, relativePaths: opts.relativePaths }), opts.echo);
  } finally {
    await release();
  }
}

function astroBuild(env: NodeJS.ProcessEnv, echo?: boolean): Promise<FixtureBuildRun> {
  return new Promise((resolve, reject) => {
    const child = spawn(path.join(repoRoot, 'node_modules', '.bin', 'astro'), ['build'], {
      cwd: repoRoot,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const collect = (chunk: Buffer) => {
      output += chunk.toString();
      if (echo) process.stdout.write(chunk);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', reject);
    child.on('close', (code) => resolve({ exitCode: code ?? 1, output }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const caseName = process.argv[2] ?? 'site';
  const run = await runFixtureBuild(caseName, { echo: true });
  process.exit(run.exitCode);
}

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
//             build copies content/ to .fixture-builds/.content/<case>/, makes
//             those commits there with those dates, and builds from the copy.
//             Files no commit names stay uncommitted (no git date).
// The built site lands in .fixture-builds/<case>/.
import { execFileSync, spawn } from 'node:child_process';
import { cp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function fixtureOutDir(caseName: string): string {
  return path.join(repoRoot, '.fixture-builds', caseName);
}

const caseDirOf = (caseName: string) => path.join(repoRoot, 'tests', 'fixtures', caseName);
const historyFileOf = (caseName: string) => path.join(caseDirOf(caseName), 'git-history.json');

/** The content root a fixture case builds from: its content/ folder, or the git copy of it. */
export function fixtureContentRoot(caseName: string): string {
  return existsSync(historyFileOf(caseName))
    ? path.join(repoRoot, '.fixture-builds', '.content', caseName)
    : path.join(caseDirOf(caseName), 'content');
}

interface HistoryCommit {
  date: string;
  paths: string[];
  message?: string;
}

/** For a case with git-history.json: copy its content into a fresh git repo with that history. */
async function prepareContentRoot(caseName: string): Promise<void> {
  const historyFile = historyFileOf(caseName);
  if (!existsSync(historyFile)) return;
  const history = JSON.parse(await readFile(historyFile, 'utf8')) as HistoryCommit[];
  const root = fixtureContentRoot(caseName);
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

export function fixtureEnv(caseName: string): NodeJS.ProcessEnv {
  const caseDir = caseDirOf(caseName);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MEILABS_CONTENT_ROOT: fixtureContentRoot(caseName),
    MEILABS_GITHUB_SOURCE: 'fixture',
    MEILABS_GITHUB_FIXTURES: path.join(caseDir, 'github'),
    MEILABS_OUT_DIR: fixtureOutDir(caseName),
    ASTRO_TELEMETRY_DISABLED: '1',
  };
  // A fixture build never sees a token, like a fork PR.
  delete env.GITHUB_TOKEN;
  delete env.MEILABS_PRIVATE_TOKEN;
  return env;
}

export interface FixtureBuildRun {
  exitCode: number;
  output: string;
}

export async function runFixtureBuild(caseName: string, opts: { echo?: boolean } = {}): Promise<FixtureBuildRun> {
  await prepareContentRoot(caseName);
  return new Promise((resolve, reject) => {
    const child = spawn(path.join(repoRoot, 'node_modules', '.bin', 'astro'), ['build'], {
      cwd: repoRoot,
      env: fixtureEnv(caseName),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const collect = (chunk: Buffer) => {
      output += chunk.toString();
      if (opts.echo) process.stdout.write(chunk);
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

// Builds the site from one fixture case, the way a deploy builds it, but with
// the fixture GitHub source and no secrets.
//
//   node scripts/build-fixture.ts <case>    (default case: site)
//
// A fixture case is a folder under tests/fixtures/<case>/ with:
//   content/  the content root (Entries, Courses, Track folders, stubs)
//   github/   what the fixture GitHub source serves (see src/github/fixture.ts)
// The built site lands in .fixture-builds/<case>/.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function fixtureOutDir(caseName: string): string {
  return path.join(repoRoot, '.fixture-builds', caseName);
}

export function fixtureEnv(caseName: string): NodeJS.ProcessEnv {
  const caseDir = path.join(repoRoot, 'tests', 'fixtures', caseName);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MEILABS_CONTENT_ROOT: path.join(caseDir, 'content'),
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

export function runFixtureBuild(caseName: string, opts: { echo?: boolean } = {}): Promise<FixtureBuildRun> {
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

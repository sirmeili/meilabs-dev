// Runs `npm run check:content` against a fixture case, with the fixture GitHub
// source and no secrets, and reports what it printed, its exit code and
// whether it wrote anything to the build's output folder.
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fixtureEnv, repoRoot } from '../../scripts/build-fixture.ts';

export interface ContentCheckRun {
  exitCode: number;
  output: string;
  /** Files the run left in its output folder (a build would write pages there). */
  pagesWritten: string[];
}

export async function runContentCheck(caseName: string): Promise<ContentCheckRun> {
  const outDir = path.join(await mkdtemp(path.join(os.tmpdir(), 'meilabs-check-')), 'dist');
  try {
    const { exitCode, output } = await new Promise<{ exitCode: number; output: string }>((resolve, reject) => {
      const child = spawn('npm', ['run', '--silent', 'check:content'], {
        cwd: repoRoot,
        env: { ...fixtureEnv(caseName), MEILABS_OUT_DIR: outDir },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
      child.on('error', reject);
      child.on('close', (code) => resolve({ exitCode: code ?? 1, output }));
    });
    const pagesWritten = await readdir(outDir, { recursive: true }).catch(() => [] as string[]);
    return { exitCode, output, pagesWritten };
  } finally {
    await rm(path.dirname(outDir), { recursive: true, force: true });
  }
}

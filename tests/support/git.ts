// Scripted git for tests that build tiny repos in temp folders: a fixed
// identity, no signing, `main` as the first branch, and an environment cleared
// of anything that would point git (or the helpers under test) elsewhere.
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** This process's environment without git's location variables, GitHub tokens or a content root. */
export function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GITHUB_TOKEN', 'MEILABS_PRIVATE_TOKEN', 'MEILABS_CONTENT_ROOT']) {
    delete env[key];
  }
  return env;
}

/** Runs git in `cwd` and returns its trimmed output; throws when it fails. `env` adds to the clean environment. */
export function git(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}): string {
  const run = spawnSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args],
    { cwd, encoding: 'utf8', env: { ...cleanEnv(), ...env } },
  );
  if (run.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${run.stderr}`);
  return run.stdout.trim();
}

/** Writes each file (path relative to `root`), making folders as needed. */
export async function writeFiles(root: string, files: Record<string, string>): Promise<void> {
  for (const [file, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), text);
  }
}

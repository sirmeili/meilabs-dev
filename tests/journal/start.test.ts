// /journal's start helper (spec #38, ticket #40): a run starts only from a
// clean working tree that's up to date with `main`, and works on its own
// branch, journal/<run-date>-<mode>, with a suffix when that name is taken.
// Each test makes a tiny repo cloned from a bare "origin" in a temp folder.
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'start.ts');

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[key];
  return env;
}

function git(cwd: string, ...args: string[]): string {
  const run = spawnSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args],
    { cwd, encoding: 'utf8', env: cleanEnv() },
  );
  if (run.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${run.stderr}`);
  return run.stdout.trim();
}

/** A clone of a bare origin whose main has one commit; returns the clone's path. */
async function repo(): Promise<{ origin: string; clone: string }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'journal-start-'));
  const origin = path.join(dir, 'origin.git');
  const seed = path.join(dir, 'seed');
  const clone = path.join(dir, 'clone');
  git(dir, 'init', '--bare', origin);
  git(dir, 'init', seed);
  await writeFile(path.join(seed, 'README.md'), 'hello\n');
  git(seed, 'add', '.');
  git(seed, 'commit', '-m', 'First');
  git(seed, 'push', origin, 'main');
  git(dir, 'clone', '-q', origin, clone);
  return { origin, clone };
}

/** Pushes one more commit to origin's main from somewhere else. */
async function advanceOrigin(origin: string): Promise<void> {
  const other = await mkdtemp(path.join(os.tmpdir(), 'journal-start-other-'));
  git(other, 'clone', '-q', origin, 'c');
  const c = path.join(other, 'c');
  await writeFile(path.join(c, 'later.md'), 'later\n');
  git(c, 'add', '.');
  git(c, 'commit', '-m', 'Later');
  git(c, 'push', '-q', 'origin', 'main');
}

function start(cwd: string, mode = 'note', date = '2026-11-30') {
  const run = spawnSync('node', [HELPER, '--mode', mode, '--date', date], { cwd, encoding: 'utf8', env: cleanEnv() });
  return { status: run.status, stdout: run.stdout.trim(), stderr: run.stderr };
}

describe('starting a /journal run', () => {
  it('switches to journal/<run-date>-<mode> from main and prints its name', async () => {
    const { clone } = await repo();
    const run = start(clone);

    expect(run).toMatchObject({ status: 0, stdout: 'journal/2026-11-30-note' });
    expect(git(clone, 'branch', '--show-current')).toBe('journal/2026-11-30-note');
    expect(git(clone, 'rev-parse', 'HEAD')).toBe(git(clone, 'rev-parse', 'origin/main'));
  });

  it('adds a suffix when that branch already exists here or on origin', async () => {
    const { clone } = await repo();
    git(clone, 'branch', 'journal/2026-11-30-note');
    git(clone, 'push', '-q', 'origin', 'main:journal/2026-11-30-note-2');

    expect(start(clone).stdout).toBe('journal/2026-11-30-note-3');
  });

  it('refuses a working tree with uncommitted changes, and stays on its branch', async () => {
    const { clone } = await repo();
    await writeFile(path.join(clone, 'README.md'), 'changed\n');
    const run = start(clone);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/not clean/);
    expect(git(clone, 'branch', '--show-current')).toBe('main');
  });

  it('refuses a working tree with untracked files', async () => {
    const { clone } = await repo();
    await writeFile(path.join(clone, 'stray.md'), 'stray\n');

    expect(start(clone).status).not.toBe(0);
  });

  it('refuses a branch that is behind main on origin', async () => {
    const { origin, clone } = await repo();
    await advanceOrigin(origin);
    const run = start(clone);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/behind/);
    expect(git(clone, 'branch', '--show-current')).toBe('main');
  });
});

// /journal's start helper (spec #38, ticket #40, amended for batches): a run
// starts only from a clean working tree, and works on a batch: a local branch
// journal/<start-date> that collects runs until `/journal pr` opens one PR.
// A run joins the open batch (a journal/ branch ahead of main with no PR) or
// starts a new one. Each test makes a tiny repo cloned from a bare "origin" in
// a temp folder, plus a fixture GitHub source for the site's pull requests.
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, git as runGit, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'start.ts');

/** Runs git in `cwd` with these arguments. */
const git = (cwd: string, ...args: string[]) => runGit(cwd, args);

/** A clone of a bare origin whose main has one commit, and an empty fixture GitHub source for the site. */
async function repo(): Promise<{ origin: string; clone: string; github: string }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'journal-start-'));
  const github = path.join(dir, 'github');
  await writeFiles(path.join(github, 'repos', 'sirmeili', 'meilabs-dev'), { 'repo.json': '{"visibility": "public"}' });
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
  return { origin, clone, github };
}

/** Makes a batch branch with one commit (adding `file`) from where `clone` is, then switches back. */
async function batch(clone: string, branch: string, file = `entries/${branch.slice('journal/'.length)}-a-draft.md`): Promise<void> {
  const back = git(clone, 'branch', '--show-current');
  git(clone, 'switch', '-q', '-c', branch);
  await writeFiles(clone, { [file]: `${branch}\n` });
  git(clone, 'add', '.');
  git(clone, 'commit', '-q', '-m', `A run on ${branch}`);
  git(clone, 'switch', '-q', back);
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

/** Runs the helper in `cwd` with the fixture GitHub source at `github`. */
function start(cwd: string, { github = '', mode = 'note', date = '2026-11-30', extra = [] as string[] } = {}) {
  const env = {
    ...cleanEnv(),
    MEILABS_GITHUB_SOURCE: 'fixture',
    MEILABS_GITHUB_FIXTURES: github || path.join(cwd, '..', 'github'),
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
  const run = spawnSync('node', [HELPER, '--mode', mode, '--date', date, ...extra], { cwd, encoding: 'utf8', env });
  return { status: run.status, stdout: run.stdout.trim(), stderr: run.stderr };
}

describe('starting a /journal run', () => {
  it('with no open batch, starts one: journal/<run-date> from main, printed as new', async () => {
    const { clone } = await repo();
    const run = start(clone);

    expect(run).toMatchObject({ status: 0, stdout: 'new journal/2026-11-30' });
    expect(git(clone, 'branch', '--show-current')).toBe('journal/2026-11-30');
    expect(git(clone, 'rev-parse', 'HEAD')).toBe(git(clone, 'rev-parse', 'origin/main'));
  });

  it('adds a suffix when that branch already exists here or on origin', async () => {
    const { clone } = await repo();
    git(clone, 'branch', 'journal/2026-11-30');
    git(clone, 'push', '-q', 'origin', 'main:journal/2026-11-30-2');

    expect(start(clone).stdout).toBe('new journal/2026-11-30-3');
  });

  it('joins the open batch: a journal/ branch ahead of main with no PR, printed as joined', async () => {
    const { clone } = await repo();
    await batch(clone, 'journal/2026-11-28');
    const run = start(clone);

    expect(run).toMatchObject({ status: 0, stdout: 'joined journal/2026-11-28' });
    expect(git(clone, 'branch', '--show-current')).toBe('journal/2026-11-28');
    expect(git(clone, 'log', '-1', '--format=%s')).toBe('A run on journal/2026-11-28');
  });

  it('never joins a batch with an open PR, since pushing to it would rerun CI; starts a new one', async () => {
    const { clone, github } = await repo();
    await batch(clone, 'journal/2026-11-28');
    await writeFiles(path.join(github, 'repos', 'sirmeili', 'meilabs-dev'), {
      'pulls.json': JSON.stringify([{ number: 7, title: '/journal', state: 'open', headRef: 'journal/2026-11-28' }]),
    });
    const run = start(clone);

    expect(run).toMatchObject({ status: 0, stdout: 'new journal/2026-11-30' });
    expect(git(clone, 'branch', '--show-current')).toBe('journal/2026-11-30');
  });

  it('never joins a batch whose PR is closed, merged or not', async () => {
    const { clone, github } = await repo();
    await batch(clone, 'journal/2026-11-28');
    await writeFiles(path.join(github, 'repos', 'sirmeili', 'meilabs-dev'), {
      'pulls.json': JSON.stringify([{ number: 7, title: '/journal', state: 'closed', headRef: 'journal/2026-11-28' }]),
    });

    expect(start(clone).stdout).toBe('new journal/2026-11-30');
  });

  it('takes no name a PR came from, even once its branch is gone, so the new batch stays joinable', async () => {
    const { clone, github } = await repo();
    await writeFiles(path.join(github, 'repos', 'sirmeili', 'meilabs-dev'), {
      'pulls.json': JSON.stringify([{ number: 7, title: '/journal', state: 'closed', headRef: 'journal/2026-11-30' }]),
    });

    expect(start(clone).stdout).toBe('new journal/2026-11-30-2');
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
    const run = start(clone);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/not clean[\s\S]*stray\.md/);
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

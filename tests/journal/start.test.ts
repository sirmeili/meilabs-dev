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
    // The helper's own git (a rebase commits) must not pick up the machine's identity or signing.
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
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

  it('with several open batches, joins the one with the newest commit and names the others', async () => {
    const { clone } = await repo();
    await batch(clone, 'journal/2026-11-29');
    await batch(clone, 'journal/2026-11-27');
    // Newest by last commit, not by name: make journal/2026-11-27's commit the newer one.
    git(clone, 'switch', '-q', 'journal/2026-11-27');
    runGit(clone, ['commit', '-q', '--amend', '--no-edit'], { GIT_COMMITTER_DATE: '2031-01-01T00:00:00Z' });
    git(clone, 'switch', '-q', 'main');
    const run = start(clone);

    expect(run.status).toBe(0);
    expect(run.stdout.split('\n')).toEqual(['joined journal/2026-11-27', 'Other open batches: journal/2026-11-29']);
    expect(git(clone, 'branch', '--show-current')).toBe('journal/2026-11-27');
  });

  it('joins a batch that is only on origin, as another session left it, tracking it', async () => {
    const { origin, clone } = await repo();
    const other = await mkdtemp(path.join(os.tmpdir(), 'journal-start-session-'));
    git(other, 'clone', '-q', origin, 'c');
    const session = path.join(other, 'c');
    await batch(session, 'journal/2026-11-28');
    git(session, 'push', '-q', 'origin', 'journal/2026-11-28');

    const run = start(clone);

    expect(run).toMatchObject({ status: 0, stdout: 'joined journal/2026-11-28' });
    expect(git(clone, 'branch', '--show-current')).toBe('journal/2026-11-28');
    expect(git(clone, 'log', '-1', '--format=%s')).toBe('A run on journal/2026-11-28');
    expect(git(clone, 'rev-parse', '--abbrev-ref', '@{upstream}')).toBe('origin/journal/2026-11-28');
  });

  it('catches a local batch up with what another session pushed to it', async () => {
    const { origin, clone } = await repo();
    await batch(clone, 'journal/2026-11-28');
    git(clone, 'push', '-q', '-u', 'origin', 'journal/2026-11-28');
    const other = await mkdtemp(path.join(os.tmpdir(), 'journal-start-session-'));
    git(other, 'clone', '-q', '-b', 'journal/2026-11-28', origin, 'c');
    const session = path.join(other, 'c');
    await writeFiles(session, { 'entries/2026-11-29-second.md': 'second\n' });
    git(session, 'add', '.');
    git(session, 'commit', '-q', '-m', 'A second run');
    git(session, 'push', '-q', 'origin', 'journal/2026-11-28');

    const run = start(clone);

    expect(run).toMatchObject({ status: 0, stdout: 'joined journal/2026-11-28' });
    expect(git(clone, 'log', '-1', '--format=%s')).toBe('A second run');
  });

  it('refuses, leaving everything as it was, when the local batch and its origin copy have diverged', async () => {
    const { origin, clone } = await repo();
    await batch(clone, 'journal/2026-11-28');
    git(clone, 'push', '-q', '-u', 'origin', 'journal/2026-11-28');
    const other = await mkdtemp(path.join(os.tmpdir(), 'journal-start-session-'));
    git(other, 'clone', '-q', '-b', 'journal/2026-11-28', origin, 'c');
    const session = path.join(other, 'c');
    await writeFiles(session, { 'entries/2026-11-29-theirs.md': 'theirs\n' });
    git(session, 'add', '.');
    git(session, 'commit', '-q', '-m', 'Their run');
    git(session, 'push', '-q', 'origin', 'journal/2026-11-28');
    git(clone, 'switch', '-q', 'journal/2026-11-28');
    await writeFiles(clone, { 'entries/2026-11-29-mine.md': 'mine\n' });
    git(clone, 'add', '.');
    git(clone, 'commit', '-q', '-m', 'My run');
    git(clone, 'switch', '-q', 'main');
    const before = git(clone, 'rev-parse', 'journal/2026-11-28');

    const run = start(clone);

    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/journal\/2026-11-28.*diverged/s);
    expect(git(clone, 'branch', '--show-current')).toBe('main');
    expect(git(clone, 'rev-parse', 'journal/2026-11-28')).toBe(before);
  });

  it('rebases a batch that is behind main onto it', async () => {
    const { origin, clone } = await repo();
    await batch(clone, 'journal/2026-11-28');
    await advanceOrigin(origin);
    const run = start(clone);

    expect(run).toMatchObject({ status: 0, stdout: 'joined journal/2026-11-28' });
    expect(git(clone, 'rev-parse', 'HEAD~1')).toBe(git(clone, 'rev-parse', 'origin/main'));
    expect(git(clone, 'log', '-1', '--format=%s')).toBe('A run on journal/2026-11-28');
  });

  it('refuses, leaving everything as it was, when rebasing the batch onto main conflicts', async () => {
    const { origin, clone } = await repo();
    await batch(clone, 'journal/2026-11-28', 'later.md');
    await advanceOrigin(origin); // adds a different later.md
    const before = git(clone, 'rev-parse', 'journal/2026-11-28');
    const run = start(clone);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/journal\/2026-11-28[\s\S]*conflict/);
    expect(git(clone, 'branch', '--show-current')).toBe('main');
    expect(git(clone, 'rev-parse', 'journal/2026-11-28')).toBe(before);
    expect(git(clone, 'status', '--porcelain')).toBe('');
  });

  it('for `/journal pr`, joins the open batch but never starts one', async () => {
    const { clone } = await repo();
    const none = start(clone, { mode: 'pr' });

    expect(none.status).not.toBe(0);
    expect(none.stderr).toMatch(/no open batch/);
    expect(git(clone, 'branch', '--show-current')).toBe('main');
    expect(git(clone, 'branch', '--list', 'journal/*')).toBe('');

    await batch(clone, 'journal/2026-11-28');
    expect(start(clone, { mode: 'pr' })).toMatchObject({ status: 0, stdout: 'joined journal/2026-11-28' });
  });

  it('with --new, starts a new batch even when one is open', async () => {
    const { clone } = await repo();
    await batch(clone, 'journal/2026-11-28');
    const run = start(clone, { extra: ['--new'] });

    expect(run).toMatchObject({ status: 0, stdout: 'new journal/2026-11-30' });
    expect(git(clone, 'rev-parse', 'HEAD')).toBe(git(clone, 'rev-parse', 'origin/main'));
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

  it('drops untracked files that the open batch already holds byte for byte, and joins it', async () => {
    const { origin, clone } = await repo();
    const other = await mkdtemp(path.join(os.tmpdir(), 'journal-start-session-'));
    git(other, 'clone', '-q', origin, 'c');
    const session = path.join(other, 'c');
    await batch(session, 'journal/2026-11-28', 'entries/2026-11-28-pushed.md');
    git(session, 'push', '-q', 'origin', 'journal/2026-11-28');
    await writeFiles(clone, { 'entries/2026-11-28-pushed.md': 'journal/2026-11-28\n' });

    const run = start(clone);

    expect(run.status).toBe(0);
    expect(run.stdout.split('\n')[0]).toBe('joined journal/2026-11-28');
    expect(run.stdout).toMatch(/already on journal\/2026-11-28[\s\S]*entries\/2026-11-28-pushed\.md/);
    expect(git(clone, 'status', '--porcelain')).toBe('');
    expect(git(clone, 'log', '-1', '--format=%s')).toBe('A run on journal/2026-11-28');
  });

  it('still refuses, touching nothing, when an untracked file differs from the batch copy', async () => {
    const { origin, clone } = await repo();
    const other = await mkdtemp(path.join(os.tmpdir(), 'journal-start-session-'));
    git(other, 'clone', '-q', origin, 'c');
    const session = path.join(other, 'c');
    await batch(session, 'journal/2026-11-28', 'entries/2026-11-28-pushed.md');
    git(session, 'push', '-q', 'origin', 'journal/2026-11-28');
    await writeFiles(clone, {
      'entries/2026-11-28-pushed.md': 'an edit the batch lacks\n',
      'entries/2026-11-29-same.md': 'unrelated\n',
    });

    const run = start(clone);

    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/not clean[\s\S]*2026-11-28-pushed\.md/);
    expect(git(clone, 'branch', '--show-current')).toBe('main');
    expect(git(clone, 'status', '--porcelain')).toContain('entries/');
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

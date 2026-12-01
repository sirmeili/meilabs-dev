// Starts a /journal run in the repo it's run from, on the run's batch:
//
//   node .claude/skills/journal/helper/start.ts --mode note [--date 2026-11-30] [--new]
//
// A batch is a branch journal/<start-date> that collects the runs' commits.
// Each run pushes it (a branch with no PR runs no CI), so the next session,
// here or elsewhere, finds it; `/journal pr` opens its one PR.
//
// 1. Refuses (exit 1, reason on stderr) if the working tree has any change to
//    a tracked file, or an untracked file the open batch doesn't already hold
//    byte for byte. Untracked files it does hold (a draft committed and pushed
//    from elsewhere, left here as a loose copy) are removed before joining.
// 2. Looks for the open batch: a journal/ branch, here or on origin, with
//    commits ahead of main (origin's main after a fetch, when there's an
//    origin; the local main otherwise) and no PR from it. With several, takes
//    the newest. A batch only on origin is checked out tracking it; a local one
//    behind its origin copy is fast-forwarded; diverged copies are refused.
// 3. Joins it (switches to it, rebasing it onto main when it's behind; on a
//    conflict, aborts the rebase, switches back and refuses), or with none
//    (or --new) makes a new batch journal/<date> from main, with -2, -3, ...
//    when the name is taken. Starting a new batch from any other branch that's
//    behind main is refused: only a batch is rebased.
//    With --mode pr (`/journal pr`) it only joins: with no open batch it refuses.
// 4. Prints "joined <branch>" or "new <branch>", then any notes for the Owner.
// --date defaults to today (local time): the run date.
import { spawnSync } from 'node:child_process';
import { unlinkSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { prBranches } from './batch-prs.ts';

function git(...args: string[]): { ok: boolean; out: string; err: string } {
  const run = spawnSync('git', args, { encoding: 'utf8' });
  return { ok: run.status === 0, out: run.stdout.trim(), err: run.stderr.trim() };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const { values } = parseArgs({
  options: { mode: { type: 'string' }, date: { type: 'string' }, new: { type: 'boolean', default: false } },
});
const mode = values.mode;
const date = values.date ?? today();
if (!mode || !/^[a-z-]+$/.test(mode)) fail('--mode is required (note, catch-up, course or pr)');
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(`--date must be YYYY-MM-DD, got "${date}"`);

const status = git('status', '--porcelain', '--untracked-files=all');
if (!status.ok) fail(`not a git repository: ${status.err}`);
const notClean = () => fail(`The working tree is not clean. Commit, stash or remove these first:\n${status.out}`);
// Changes to tracked files always stop the run. Untracked files are checked
// against the open batch below: copies it already holds are dropped.
if (status.out.split('\n').some((l) => l && !l.startsWith('??'))) notClean();
const untracked = git('ls-files', '--others', '--exclude-standard').out.split('\n').filter(Boolean);

const hasOrigin = git('remote').out.split('\n').includes('origin');
if (hasOrigin) {
  const fetch = git('fetch', '--quiet', 'origin');
  if (!fetch.ok) fail(`couldn't fetch origin: ${fetch.err}`);
}
const main = hasOrigin ? 'origin/main' : 'main';

/** Commits `from` has that `to` doesn't. */
function countAhead(from: string, to: string): number {
  const count = git('rev-list', '--count', `${to}..${from}`);
  if (!count.ok) fail(`couldn't compare ${from} with ${to}: ${count.err}`);
  return Number(count.out);
}

/**
 * The branches this site's PRs, open or closed, came from. A batch with an
 * open PR is never joined (pushing to it would rerun CI), and one whose PR was
 * closed is done, merged or not.
 */
async function withPrs(): Promise<Set<string>> {
  try {
    return await prBranches();
  } catch (e) {
    fail(`couldn't list this site's pull requests, so there's no telling which batch is open: ${(e as Error).message}`);
  }
}

/** Whether `a` is an ancestor of `b` (or the same commit). */
const isAncestor = (a: string, b: string) => git('merge-base', '--is-ancestor', a, b).ok;

/**
 * Every journal/ branch here or on origin, by name, with the ref that holds its
 * newest work: the local branch, or origin's copy when another session pushed
 * more to it (or there's no local one). A batch is pushed after each run, so a
 * fresh session (or another machine) finds it on origin.
 */
interface BatchRef {
  name: string;
  local: boolean;
  remote: boolean;
  /** The ref holding the newest work; the local one when the copies diverged. */
  tip: string;
  diverged: boolean;
}
function batchRefs(): BatchRef[] {
  const names = new Set<string>();
  const local = new Set(
    git('for-each-ref', '--format=%(refname:short)', 'refs/heads/journal/').out.split('\n').filter(Boolean),
  );
  const remote = new Set(
    hasOrigin
      ? git('for-each-ref', '--format=%(refname:lstrip=3)', 'refs/remotes/origin/journal/').out.split('\n').filter(Boolean)
      : [],
  );
  for (const n of [...local, ...remote]) names.add(n);
  return [...names].map((name) => {
    const l = local.has(name);
    const r = remote.has(name);
    const remoteRef = `refs/remotes/origin/${name}`;
    const localRef = `refs/heads/${name}`;
    if (!l) return { name, local: l, remote: r, tip: remoteRef, diverged: false };
    if (!r || isAncestor(remoteRef, localRef)) return { name, local: l, remote: r, tip: localRef, diverged: false };
    if (isAncestor(localRef, remoteRef)) return { name, local: l, remote: r, tip: remoteRef, diverged: false };
    return { name, local: l, remote: r, tip: localRef, diverged: true };
  });
}

/** Committer time of a ref's tip, for "newest first". */
const tipTime = (ref: string) => Number(git('log', '-1', '--format=%ct', ref).out) || 0;

const withPr = await withPrs();
// Open batches: journal/ branches (here or on origin) ahead of main with no PR, newest commit first.
const batches = values.new
  ? []
  : batchRefs()
      .filter((b) => !withPr.has(b.name) && countAhead(b.tip, main) > 0)
      .sort((a, b) => tipTime(b.tip) - tipTime(a.tip));
/**
 * Untracked files the batch already holds byte for byte at `tip`: a draft a
 * run wrote, committed and pushed from elsewhere, left here as a loose copy.
 * Null when any untracked file isn't such a copy.
 */
function looseCopies(tip: string): string[] | null {
  for (const file of untracked) {
    const inBatch = git('rev-parse', '--verify', '--quiet', `${tip}:${file}`);
    if (!inBatch.ok || git('hash-object', '--', file).out !== inBatch.out) return null;
  }
  return untracked;
}

let dropped: string[] = [];
if (untracked.length > 0) {
  const batch = batches[0];
  const copies = batch && !batch.diverged ? looseCopies(batch.tip) : null;
  if (!copies) notClean();
  // Safe to remove: the batch holds each one exactly, so nothing is lost.
  for (const file of copies) unlinkSync(file);
  dropped = copies;
}

if (batches.length > 0) {
  const batch = batches[0];
  const branch = batch.name;
  if (batch.diverged) {
    fail(
      `The open batch ${branch} and its copy on origin have diverged (both have runs the other lacks), so nothing changed.\n` +
        `Reconcile them by hand (git switch ${branch} && git pull --rebase), or start a new batch with --new.`,
    );
  }
  const from = git('branch', '--show-current').out;
  const sw = batch.local
    ? git('switch', '--quiet', branch)
    : git('switch', '--quiet', '--track', `origin/${branch}`);
  if (!sw.ok) fail(`couldn't switch to ${branch}: ${sw.err}`);
  if (batch.local && batch.tip !== `refs/heads/${branch}`) {
    // Another session pushed more runs: catch up with them.
    const ff = git('merge', '--quiet', '--ff-only', batch.tip);
    if (!ff.ok) {
      if (from) git('switch', '--quiet', from);
      fail(`couldn't catch ${branch} up with origin: ${ff.err}`);
    }
  }
  if (countAhead(main, branch) > 0) {
    const rebase = git('rebase', '--quiet', main);
    if (!rebase.ok) {
      git('rebase', '--abort');
      if (from) git('switch', '--quiet', from);
      fail(
        `The open batch ${branch} is behind ${main}, and rebasing it onto ${main} hit a conflict, so nothing changed.\n` +
          `Rebase it by hand (git switch ${branch} && git rebase ${main}), or start a new batch with --new.\n${rebase.err}`,
      );
    }
  }
  console.log(`joined ${branch}`);
  if (dropped.length > 0) {
    console.log(`Removed loose copies of files already on ${branch}, byte for byte: ${dropped.join(', ')}`);
  }
  if (batches.length > 1) console.log(`Other open batches: ${batches.slice(1).map((b) => b.name).join(', ')}`);
  process.exit(0);
}

if (mode === 'pr') fail('There is no open batch: no journal/ branch, here or on origin, is ahead of main without a PR.');

const behind = countAhead(main, 'HEAD');
if (behind > 0) fail(`This branch is ${behind} commit(s) behind ${main}. Update it first.`);

const taken = (name: string) =>
  withPr.has(name) ||
  git('rev-parse', '--verify', '--quiet', `refs/heads/${name}`).ok ||
  (hasOrigin && git('rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}`).ok);
const base = `journal/${date}`;
let branch = base;
for (let n = 2; taken(branch); n++) branch = `${base}-${n}`;

const sw = git('switch', '--quiet', '--no-track', '-c', branch, main);
if (!sw.ok) fail(`couldn't create ${branch}: ${sw.err}`);
console.log(`new ${branch}`);

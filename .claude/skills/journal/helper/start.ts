// Starts a /journal run in the repo it's run from, on the run's batch:
//
//   node .claude/skills/journal/helper/start.ts --mode note [--date 2026-11-30] [--new]
//
// A batch is a local branch journal/<start-date> that collects the runs'
// commits until `/journal pr` pushes it and opens one PR.
//
// 1. Refuses (exit 1, reason on stderr) if the working tree has any change or
//    untracked file.
// 2. Looks for the open batch: a local journal/ branch with commits ahead of
//    main (origin's main after a fetch, when there's an origin; the local main
//    otherwise) and no PR from it. With several, takes the newest.
// 3. Joins it (switches to it, rebasing it onto main when it's behind; on a
//    conflict, aborts the rebase, switches back and refuses), or with none
//    (or --new) makes a new batch journal/<date> from main, with -2, -3, ...
//    when the name is taken. Starting a new batch from any other branch that's
//    behind main is refused: only a batch is rebased.
//    With --mode pr (`/journal pr`) it only joins: with no open batch it refuses.
// 4. Prints "joined <branch>" or "new <branch>", then any notes for the Owner.
// --date defaults to today (local time): the run date.
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { readBuildConfig, SITE_REPO } from '../../../../src/config.ts';
import { useGhLoginToken } from '../../../../src/github/gh-login.ts';
import { createGitHubSource } from '../../../../src/github/index.ts';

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

const status = git('status', '--porcelain');
if (!status.ok) fail(`not a git repository: ${status.err}`);
if (status.out) fail(`The working tree is not clean. Commit, stash or remove these first:\n${status.out}`);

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
async function prBranches(): Promise<Set<string>> {
  const env = { ...process.env };
  useGhLoginToken(env);
  const github = createGitHubSource(readBuildConfig(env).github);
  try {
    const pulls = await github.listPullRequests(`${SITE_REPO.owner}/${SITE_REPO.repo}`, { state: 'all' });
    return new Set(pulls.map((p) => p.headRef));
  } catch (e) {
    fail(`couldn't list this site's pull requests, so there's no telling which batch is open: ${(e as Error).message}`);
  }
}

const localBatches = git('for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads/journal/')
  .out.split('\n')
  .filter(Boolean);
const withPr = await prBranches();
// Open batches: journal/ branches ahead of main with no PR, newest commit first.
const batches = values.new ? [] : localBatches.filter((b) => !withPr.has(b) && countAhead(b, main) > 0);
if (batches.length > 0) {
  const branch = batches[0];
  const from = git('branch', '--show-current').out;
  const sw = git('switch', '--quiet', branch);
  if (!sw.ok) fail(`couldn't switch to ${branch}: ${sw.err}`);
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
  if (batches.length > 1) console.log(`Other open batches: ${batches.slice(1).join(', ')}`);
  process.exit(0);
}

if (mode === 'pr') fail('There is no open batch: no local journal/ branch is ahead of main without a PR.');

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

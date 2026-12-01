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
// 3. Joins it (switches to it), or with none (or --new) makes a new batch
//    journal/<date> from main, with -2, -3, ... when the name is taken.
// 4. Prints "joined <branch>" or "new <branch>", then any notes for the Owner.
// --date defaults to today (local time): the run date.
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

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

/** Local journal/ branches with commits ahead of main, newest commit first. */
function openBatches(): string[] {
  const branches = git('for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads/journal/').out;
  return branches
    .split('\n')
    .filter(Boolean)
    .filter((b) => countAhead(b, main) > 0);
}

const batches = values.new ? [] : openBatches();
if (batches.length > 0) {
  const branch = batches[0];
  const sw = git('switch', '--quiet', branch);
  if (!sw.ok) fail(`couldn't switch to ${branch}: ${sw.err}`);
  console.log(`joined ${branch}`);
  process.exit(0);
}

const behind = countAhead(main, 'HEAD');
if (behind > 0) fail(`This branch is ${behind} commit(s) behind ${main}. Update it first.`);

const taken = (name: string) =>
  git('rev-parse', '--verify', '--quiet', `refs/heads/${name}`).ok ||
  (hasOrigin && git('rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}`).ok);
const base = `journal/${date}`;
let branch = base;
for (let n = 2; taken(branch); n++) branch = `${base}-${n}`;

const sw = git('switch', '--quiet', '--no-track', '-c', branch, main);
if (!sw.ok) fail(`couldn't create ${branch}: ${sw.err}`);
console.log(`new ${branch}`);

// Starts a /journal run in the repo it's run from:
//
//   node .claude/skills/journal/helper/start.ts --mode note [--date 2026-11-30]
//
// 1. Refuses (exit 1, reason on stderr) if the working tree has any change or
//    untracked file, or if the current branch is behind main (origin's main
//    after a fetch, when there's an origin; the local main otherwise).
// 2. Switches to a new branch journal/<date>-<mode> made from that main,
//    with -2, -3, ... when the name is taken here or on origin.
// 3. Prints the branch name.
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

const { values } = parseArgs({ options: { mode: { type: 'string' }, date: { type: 'string' } } });
const mode = values.mode;
const date = values.date ?? today();
if (!mode || !/^[a-z-]+$/.test(mode)) fail('--mode is required (note, catch-up or course)');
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
const behind = git('rev-list', '--count', `HEAD..${main}`);
if (!behind.ok) fail(`couldn't compare with ${main}: ${behind.err}`);
if (Number(behind.out) > 0) fail(`This branch is ${behind.out} commit(s) behind ${main}. Update it first.`);

const taken = (name: string) =>
  git('rev-parse', '--verify', '--quiet', `refs/heads/${name}`).ok ||
  (hasOrigin && git('rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}`).ok);
const base = `journal/${date}-${mode}`;
let branch = base;
for (let n = 2; taken(branch); n++) branch = `${base}-${n}`;

const sw = git('switch', '--quiet', '--no-track', '-c', branch, main);
if (!sw.ok) fail(`couldn't create ${branch}: ${sw.err}`);
console.log(branch);

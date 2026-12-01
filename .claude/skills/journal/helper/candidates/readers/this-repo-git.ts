// This repo's own history, read with local git:
//
// - every commit on main (origin's main when there's an origin);
// - the commits of abandoned branches, flagged `abandoned-branch` with the
//   branch's name in notes.branch. A branch is abandoned only when all of
//   these hold: it's on origin; it isn't /journal's own (journal/*); it isn't
//   merged into main, even as a squash or a rebase (`git cherry` still shows a
//   commit main lacks); and its last commit is more than 30 days before the
//   window's end, with commits on main after it. Going quiet for a while isn't
//   a dead end (spec #38, story 42);
// - other unmerged branches, including every local-only one (paused work,
//   agent worktrees), are left out: their commits aren't returned and each
//   branch is listed as skipped. Merged branches are left out silently.
//
// A revert and the commit it reverts are both flagged `revert`. Commits that
// only touch Entries are left out, and so are commits that only touch Learning
// records and Lessons when the Learning reader returns a Source for each.
import { git, logCommits, mainBranch, type LoggedCommit } from '../git.ts';
import { type Candidate, SITE_REPO_PRIVATE, type Skipped, type SourceReader } from '../types.ts';
import { flagReverts } from '../reverts.ts';
import { isLearningSourcePath, learningSourceFiles } from './learning.ts';

/**
 * Whether a commit is left out: one that only touches Entries is /journal's
 * own output, not work to write up; one that only touches Learning records and
 * Lessons, each of which the Learning reader returns as a Source, is returned
 * there as those records and Lessons. `learningSources` holds "<sha>:<file>"
 * for each of those.
 */
const leftOut = ({ sha, paths }: LoggedCommit, learningSources: Set<string>) =>
  paths.length > 0 &&
  (paths.every((p) => p.startsWith('entries/')) || paths.every((p) => isLearningSourcePath(p) && learningSources.has(`${sha}:${p}`)));

/**
 * Branches other than main, HEAD and /journal's own, by name, each with the
 * ref to read: origin's when it has the branch, else the local one.
 */
function branches(repoDir: string): { name: string; ref: string; onOrigin: boolean }[] {
  const found = new Map<string, { name: string; ref: string; onOrigin: boolean }>();
  for (const ref of git(repoDir, 'for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin').split('\n')) {
    if (!ref) continue;
    const onOrigin = ref.startsWith('refs/remotes/origin/');
    const name = ref.replace(/^refs\/heads\/|^refs\/remotes\/origin\//, '');
    if (name === 'main' || name === 'HEAD' || name.startsWith('journal/')) continue;
    if (onOrigin || !found.has(name)) found.set(name, { name, ref, onOrigin });
  }
  return [...found.values()];
}

/** Whether every commit of a branch is in main, as itself or as an equivalent patch (a squash or a rebase). */
const merged = (repoDir: string, main: string, ref: string) =>
  !git(repoDir, 'cherry', main, ref)
    .split('\n')
    .some((line) => line.startsWith('+'));

/** The day `days` days before a YYYY-MM-DD day. */
function daysBefore(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/**
 * Whether an unmerged branch has gone stale: its last commit more than 30 days
 * before `end`, and main has commits after it.
 */
function stale(repoDir: string, main: string, ref: string, end: string): boolean {
  const [tipTime, tipDate] = git(repoDir, 'log', '-1', '--format=%ct %cI', ref).trim().split(' ');
  const newestOnMain = Number(git(repoDir, 'log', '-1', '--format=%ct', main).trim());
  return tipDate.slice(0, 10) < daysBefore(end, 30) && newestOnMain > Number(tipTime);
}

const reader: SourceReader = {
  name: 'this repo’s git history',

  async read({ contentRoot, siteRepo, window }) {
    const main = mainBranch(contentRoot);
    if (!main) return { candidates: [], skipped: [{ what: 'this repo’s git history', reason: 'no main branch' }] };
    const toCandidate = (c: LoggedCommit, extra: Partial<Candidate> = {}): Candidate => ({
      source: { commit: `${siteRepo}@${c.sha}` },
      date: c.date,
      repo: siteRepo,
      paths: c.paths,
      summary: c.subject,
      private: SITE_REPO_PRIVATE,
      signals: [],
      ...extra,
    });

    const commits = new Map<string, { logged: LoggedCommit; candidate: Candidate }>();
    for (const c of logCommits(contentRoot, main)) commits.set(c.sha, { logged: c, candidate: toCandidate(c) });

    const skipped: Skipped[] = [];
    for (const { name, ref, onOrigin } of branches(contentRoot)) {
      if (merged(contentRoot, main, ref)) continue;
      if (!onOrigin || !stale(contentRoot, main, ref, window.end)) {
        skipped.push({ what: `branch ${name}`, reason: 'not merged into main yet' });
        continue;
      }
      for (const c of logCommits(contentRoot, `${main}..${ref}`)) {
        if (commits.has(c.sha)) continue;
        commits.set(c.sha, { logged: c, candidate: toCandidate(c, { signals: ['abandoned-branch'], notes: { branch: name } }) });
      }
    }

    flagReverts([...commits.values()].map(({ logged, candidate }) => ({ logged, signals: candidate.signals })));

    const learningSources = learningSourceFiles(contentRoot);
    const candidates = [...commits.values()]
      .filter(({ logged }) => !leftOut(logged, learningSources))
      .map((c) => c.candidate)
      .reverse();
    return { candidates, skipped };
  },
};

export default reader;

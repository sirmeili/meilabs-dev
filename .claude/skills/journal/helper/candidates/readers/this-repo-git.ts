// This repo's own history, read with local git:
//
// - every commit on main (origin's main when there's an origin);
// - the commits of abandoned branches: branches, here or on origin, that
//   aren't merged into main and that main has moved on from (main has a commit
//   the branch lacks, newer than the branch's last commit). They're flagged
//   `abandoned-branch`, with the branch's name in notes.branch;
// - other unmerged branches are still in progress: their commits are left out
//   and each branch is listed as skipped.
//
// A revert and the commit it reverts are both flagged `revert`. Commits that
// only touch Entries are left out, and so are commits that only touch Learning
// records and Lessons when the Learning reader returns a Source for each.
import { git, gitOk, logCommits, mainBranch, type LoggedCommit } from '../git.ts';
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

/** Branch names (local, and origin's without "origin/") other than main, HEAD and /journal's own. */
function branches(repoDir: string): { name: string; ref: string }[] {
  const out = git(repoDir, 'for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin');
  return out
    .split('\n')
    .filter(Boolean)
    .map((ref) => ({ ref, name: ref.replace(/^refs\/heads\/|^refs\/remotes\/origin\//, '') }))
    .filter(({ name }) => name !== 'main' && name !== 'HEAD' && !name.startsWith('journal/'));
}

/** Whether main has moved on from a branch: a commit on main, not on the branch, newer than the branch's tip. */
function mainMovedOn(repoDir: string, main: string, ref: string): boolean {
  const tip = Number(git(repoDir, 'log', '-1', '--format=%ct', ref).trim());
  const newestOnMainOnly = git(repoDir, 'log', '-1', '--format=%ct', `${ref}..${main}`).trim();
  return newestOnMainOnly !== '' && Number(newestOnMainOnly) > tip;
}

const reader: SourceReader = {
  name: 'this repo’s git history',

  async read({ contentRoot, siteRepo }) {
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
    const seenBranches = new Set<string>();
    for (const { name, ref } of branches(contentRoot)) {
      if (seenBranches.has(name) || gitOk(contentRoot, 'merge-base', '--is-ancestor', ref, main)) continue;
      seenBranches.add(name);
      if (!mainMovedOn(contentRoot, main, ref)) {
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

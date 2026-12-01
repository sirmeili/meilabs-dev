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
// only touch Entries, or only Learning records and Lessons, are left out.
import { git, gitOk, logCommits, type LoggedCommit } from '../git.ts';
import type { Candidate, Skipped, SourceReader } from '../types.ts';
import { isLearningSourcePath } from './learning.ts';

/**
 * Commits left out: one that only touches Entries is /journal's own output, not
 * work to write up; one that only touches Learning records and Lessons is
 * returned by the Learning reader, as those records and Lessons.
 */
const leftOut = (paths: string[]) =>
  paths.length > 0 && (paths.every((p) => p.startsWith('entries/')) || paths.every(isLearningSourcePath));

/** The sha a revert commit names in its message ("This reverts commit <sha>."), if it is one. */
const revertedSha = (c: LoggedCommit) => /This reverts commit ([0-9a-f]{7,40})/.exec(c.body)?.[1];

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
    const main = gitOk(contentRoot, 'rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main') ? 'origin/main' : 'main';
    if (!gitOk(contentRoot, 'rev-parse', '--verify', '--quiet', main)) {
      return { candidates: [], skipped: [{ what: 'this repo’s git history', reason: `no ${main} branch` }] };
    }
    const toCandidate = (c: LoggedCommit, extra: Partial<Candidate> = {}): Candidate => ({
      source: { commit: `${siteRepo}@${c.sha}` },
      date: c.date,
      repo: siteRepo,
      paths: c.paths,
      summary: c.subject,
      // The site is built and deployed from this repo, so it's public.
      private: false,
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

    for (const { logged, candidate } of commits.values()) {
      const reverted = revertedSha(logged);
      if (!reverted) continue;
      candidate.signals.push('revert');
      const target = [...commits.values()].find(({ logged: l }) => l.sha.startsWith(reverted));
      if (target && !target.candidate.signals.includes('revert')) target.candidate.signals.push('revert');
    }

    const candidates = [...commits.values()].map((c) => c.candidate).filter((c) => !leftOut(c.paths)).reverse();
    return { candidates, skipped };
  },
};

export default reader;

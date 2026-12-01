// Local git, for readers that read a repo's history. From a private clone
// they take commit metadata and paths only (spec #38, "Boundaries"); file
// contents are read only from this repo, which is public, and from public
// clones' meilabs files.
import { spawnSync } from 'node:child_process';

export function git(repoDir: string, ...args: string[]): string {
  const run = spawnSync('git', ['-C', repoDir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${repoDir}: ${run.stderr.trim()}`);
  return run.stdout;
}

/** Whether a git command succeeds (for checks like `merge-base --is-ancestor`). */
export function gitOk(repoDir: string, ...args: string[]): boolean {
  return spawnSync('git', ['-C', repoDir, ...args], { encoding: 'utf8' }).status === 0;
}

/** This repo's main branch: origin's main when there's an origin, else the local main; null when there's neither. */
export function mainBranch(repoDir: string): string | null {
  if (gitOk(repoDir, 'rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main')) return 'origin/main';
  if (gitOk(repoDir, 'rev-parse', '--verify', '--quiet', 'refs/heads/main')) return 'main';
  return null;
}

/** A file's text at a revision, or null when it isn't there. */
export function fileAt(repoDir: string, rev: string, file: string): string | null {
  return gitOk(repoDir, 'cat-file', '-e', `${rev}:${file}`) ? git(repoDir, 'show', `${rev}:${file}`) : null;
}

export interface LoggedCommit {
  sha: string;
  /** The day it was committed, YYYY-MM-DD, in the committer’s time zone (GitHub dates commits the same way). */
  date: string;
  subject: string;
  body: string;
  paths: string[];
}

/** Non-merge commits from `git log <revs>`, newest first, with the paths each touched. */
export function logCommits(repoDir: string, ...revs: string[]): LoggedCommit[] {
  const out = git(repoDir, 'log', '--no-merges', '--name-only', '--format=%x1e%H%x1f%cI%x1f%s%x1f%b%x1f', ...revs, '--');
  return out
    .split('\x1e')
    .filter((r) => r.trim())
    .map((record) => {
      const [sha, date, subject, body, names] = record.split('\x1f');
      return {
        sha,
        date: date.slice(0, 10),
        subject,
        body: body.trim(),
        paths: names.split('\n').map((n) => n.trim()).filter(Boolean),
      };
    });
}

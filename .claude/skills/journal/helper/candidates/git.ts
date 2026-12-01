// Local git, for readers that read a repo's history. Metadata and paths only:
// never file contents (spec #38, "Boundaries").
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

export interface LoggedCommit {
  sha: string;
  /** The author's own day, YYYY-MM-DD. */
  date: string;
  subject: string;
  body: string;
  paths: string[];
}

/** Non-merge commits from `git log <revs>`, newest first, with the paths each touched. */
export function logCommits(repoDir: string, ...revs: string[]): LoggedCommit[] {
  const out = git(repoDir, 'log', '--no-merges', '--name-only', '--format=%x1e%H%x1f%aI%x1f%s%x1f%b%x1f', ...revs, '--');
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

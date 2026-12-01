// Recent commit history, as Skill, Project and Prototype pages show it. A
// private repo shows none: its callers return [] before asking GitHub.
import type { Commit } from './github/index.ts';

/** One commit in a history list: its first line only. */
export interface HistoryCommit {
  sha: string;
  message: string;
  date: string;
  url: string;
}

/** A commit's first line. */
export function commitTitle(message: string): string {
  return message.split('\n')[0].trim();
}

/** Commits as a history list shows them. */
export function toHistory(commits: readonly Commit[]): HistoryCommit[] {
  return commits.map((c) => ({ sha: c.sha, message: commitTitle(c.message), date: c.date, url: c.url }));
}

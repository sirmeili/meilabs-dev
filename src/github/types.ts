// The GitHub source: the only module that talks to GitHub. Callers get plain
// data; HTTP, tokens and paging stay inside the implementations.
//
// Repos are named "owner/name", as stubs name them.

export type Visibility = 'public' | 'private';

export interface IssueComment {
  /** GitHub login of the comment's author. */
  author: string;
  body: string;
  createdAt: string;
}

export interface Issue {
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  /** Why it was closed (or reopened); null while it never was. */
  stateReason: 'completed' | 'not_planned' | 'duplicate' | 'reopened' | null;
  labels: string[];
  /** GitHub login of whoever opened it. */
  author: string;
  url: string;
  createdAt: string;
  closedAt: string | null;
  /** Every comment, oldest first. */
  comments: IssueComment[];
}

export interface PullRequest {
  number: number;
  title: string;
  state: 'open' | 'closed';
  /** The branch it comes from, e.g. "journal/2026-11-30-note". */
  headRef: string;
  url: string;
}

export interface Commit {
  sha: string;
  message: string;
  date: string;
  url: string;
}

/** A published release. */
export interface Release {
  /** Its tag, e.g. "v0.3.0". */
  tag: string;
  /** When it was published. */
  date: string;
  url: string;
}

/** An issue listed under another, as GitHub's sub-issues. */
export interface SubIssue {
  number: number;
  title: string;
  state: 'open' | 'closed';
  url: string;
  /** Its own sub-issues: how many there are, and how many are closed. */
  subIssues: { total: number; completed: number };
  /** The number of the milestone it's in; null when it's in none. */
  milestone: number | null;
}

/** A GitHub milestone, with how many of its issues are open and closed. */
export interface Milestone {
  number: number;
  /** As written on GitHub, e.g. "M10 Print requests, Phase 2". */
  title: string;
  state: 'open' | 'closed';
  openIssues: number;
  closedIssues: number;
  url: string;
}

/** A commit with the files it added, changed or removed, relative to the repo root, sorted. */
export interface TouchedCommit extends Commit {
  paths: string[];
}

/** Days are YYYY-MM-DD, inclusive, read in UTC; either may be left out. */
export interface CommitDays {
  since?: string | null;
  until?: string;
}

export interface ListIssuesOptions {
  /** Only issues with this exact label. */
  label?: string;
  /** Only issues with at least one label that starts with this, e.g. "wayfinder:". */
  labelPrefix?: string;
  /** Only open or only closed issues; both by default. */
  state?: 'open' | 'closed' | 'all';
}

export interface GitHubSource {
  /** Issues in a repo (never pull requests), lowest number first, filtered by `opts`. Throws RepoUnreadableError for an unreadable repo. */
  listIssues(repo: string, opts?: ListIssuesOptions): Promise<Issue[]>;
  /** Pull requests in a repo, lowest number first; open and closed by default. Throws RepoUnreadableError for an unreadable repo. */
  listPullRequests(repo: string, opts?: { state?: 'open' | 'closed' | 'all' }): Promise<PullRequest[]>;
  /** Paths of the files a pull request adds, changes or removes, sorted. Throws RepoUnreadableError for an unreadable repo. */
  listPullRequestFiles(repo: string, number: number): Promise<string[]>;
  /** Throws RepoUnreadableError when the repo can't be read with the tokens we have. */
  getVisibility(repo: string): Promise<Visibility>;
  /**
   * The file's text, or null when the repo has no such file. Reads the default
   * branch, or `opts.ref` (a branch name) when given. Throws RepoUnreadableError for an unreadable repo.
   */
  readFile(repo: string, path: string, opts?: { ref?: string }): Promise<string | null>;
  /**
   * The file's bytes, as they are (for files that aren't text, like a 3D
   * model's parts), or null when the repo has no such file. Reads the default
   * branch, or `opts.ref` when given. Throws RepoUnreadableError for an unreadable repo.
   */
  readFileBytes(repo: string, path: string, opts?: { ref?: string }): Promise<Uint8Array | null>;
  /** Names of the folders directly inside a folder, sorted; [] when the repo has no such folder. Throws RepoUnreadableError for an unreadable repo. */
  listFolders(repo: string, path: string): Promise<string[]>;
  /** Names of the files directly inside a folder (not its folders), sorted; [] when the repo has no such folder. Throws RepoUnreadableError for an unreadable repo. */
  listFiles(repo: string, path: string): Promise<string[]>;
  /** Recent commits touching a path (a file or a folder; "" for the whole repo), newest first. Throws RepoUnreadableError for an unreadable repo. */
  listCommits(repo: string, path: string, opts?: { limit?: number }): Promise<Commit[]>;
  /**
   * Every commit on the default branch committed between two days, newest
   * first, each dated by when it was committed, with the paths it touched. Throws RepoUnreadableError for an unreadable repo.
   */
  listCommitsBetween(repo: string, days: CommitDays): Promise<TouchedCommit[]>;
  /** A repo's published releases (never drafts), newest first. Throws RepoUnreadableError for an unreadable repo. */
  listReleases(repo: string): Promise<Release[]>;
  /** The languages GitHub finds in a repo's code, most code first. Throws RepoUnreadableError for an unreadable repo. */
  listLanguages(repo: string): Promise<string[]>;
  /** When the default branch's first commit was made; null while the repo has no commits. Throws RepoUnreadableError for an unreadable repo. */
  firstCommitDate(repo: string): Promise<string | null>;
  /**
   * An issue's sub-issues, in the order the issue lists them. Throws
   * RepoUnreadableError for an unreadable repo, and MissingIssueError when a
   * readable repo has no such issue.
   */
  listSubIssues(repo: string, number: number): Promise<SubIssue[]>;
  /** A repo's milestones, open and closed, lowest number (oldest) first. Throws RepoUnreadableError for an unreadable repo. */
  listMilestones(repo: string): Promise<Milestone[]>;
}

/** The repo doesn't exist, or the tokens we have can't read it. */
export class RepoUnreadableError extends Error {
  readonly repo: string;

  constructor(repo: string, detail?: string) {
    super(`can't read GitHub repo ${repo}${detail ? `: ${detail}` : ''}`);
    this.name = 'RepoUnreadableError';
    this.repo = repo;
  }
}

export const DEFAULT_COMMIT_LIMIT = 10;

/** A readable repo has no issue with that number. */
export class MissingIssueError extends Error {
  readonly repo: string;
  readonly number: number;

  constructor(repo: string, number: number) {
    super(`GitHub has no issue ${repo}#${number}`);
    this.name = 'MissingIssueError';
    this.repo = repo;
    this.number = number;
  }
}

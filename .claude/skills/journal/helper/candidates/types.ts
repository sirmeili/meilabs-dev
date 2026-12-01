// The shapes the candidates helper works in. A source reader (one file in
// readers/) finds one kind of Source; the helper keeps those in the window that
// no Entry covers.
import type { GitHubSource } from '../../../../../src/github/index.ts';

/**
 * Something about a Source that suggests what kind of Entry it is (spec #38).
 * `superseded`: a Learning record the Owner changed their mind about.
 */
export type Signal = 'revert' | 'abandoned-branch' | 'status-abandoned' | 'verdict-refuted' | 'course-status-change' | 'superseded';

/** A Source that no Entry covers yet, as the helper prints it. */
export interface Candidate {
  /** The Source as it's written in an Entry's `sources:`, e.g. {commit: "owner/repo@<sha>"}. */
  source: Record<string, string>;
  /** YYYY-MM-DD it happened (the day a commit was committed, the day an issue closed). */
  date: string;
  /** "owner/name" it's from. */
  repo: string;
  /** Files it touched, relative to the repo root ([] when that doesn't apply). */
  paths: string[];
  /** One line: a commit's subject, an issue's title, a record's title. */
  summary: string;
  /** From a private repo: its draft needs scrubbing. */
  private: boolean;
  signals: Signal[];
  /** Facts a reader adds for the Thread grouping, e.g. {branch: "spike/x"}. */
  notes?: CandidateNotes;
}

/** The facts readers add to a Candidate; each is there only when it applies. */
export interface CandidateNotes {
  /** The abandoned branch a commit is on. */
  branch?: string;
  /** The Track of a Learning record or Lesson. */
  track?: string;
  /** Its Area, as an `area:` ref ("<track>/<slug>"). */
  area?: string;
  /** The Lesson's file, for a commit that added one. */
  lesson?: string;
  /** The record that replaced a superseded one, as a `record:` id. */
  supersededBy?: string;
  /** A Course status change's old status. */
  from?: string;
  /** A Course status change's new status. */
  to?: string;
  /** The Project stub (its id) whose repo a commit is from. */
  project?: string;
  /** The Prototype stub (its id) whose repo a commit is from. */
  prototype?: string;
}

/** Candidates from this repo aren't private: the site is built and deployed from it, so it's public. */
export const SITE_REPO_PRIVATE = false;

/** Something a reader couldn't look at, and why. */
export interface Skipped {
  what: string;
  reason: string;
}

export interface Window {
  /** First day looked at, YYYY-MM-DD; null when there's no Entry to start from (all history). */
  start: string | null;
  /** Last day looked at (the run date). */
  end: string;
  startChosenBy: 'since' | 'newest-entry-with-evidence' | 'no-entry-with-evidence';
}

export interface ReaderContext {
  /** This repo's working tree: the content root, and the git repo read for history. */
  contentRoot: string;
  /** Where the Owner's local clones of other repos live, when given. */
  clonesDir?: string;
  /** This repo on GitHub, "owner/name". */
  siteRepo: string;
  window: Window;
  /** The only way to reach GitHub. */
  github: GitHubSource;
}

export interface ReaderResult {
  candidates: Candidate[];
  skipped?: Skipped[];
}

/** Finds one kind of Source. Each file in readers/ default-exports one. */
export interface SourceReader {
  name: string;
  read(ctx: ReaderContext): Promise<ReaderResult>;
}

// Learning records and Lessons in this repo's history on main, read with local
// git (this repo is public, so reading its files at a commit is fine):
//
// - a record added, or whose `status` changed to "superseded by …", is a
//   `record:` Source dated by that commit. A superseded one is flagged
//   `superseded`: the Owner changed their mind (notes.supersededBy names the
//   record that replaced it, when it's in the same Track's history);
// - a Lesson added is the commit that added it (Lessons aren't a Source type),
//   with the Lesson's file in notes.lesson.
//
// Each comes with notes.track, and notes.area ("<track>/<slug>", as an `area:`
// ref) when the record or Lesson names its Area, for /journal's `about:`
// suggestions. When this reader returns a Source for every record and Lesson
// a commit touches, and the commit touches nothing else, this repo's git
// reader leaves the commit to it. A commit that only edits a record or a
// Lesson (no new record, no change of mind, no new Lesson) is returned by
// this repo's git reader as a plain commit.
import path from 'node:path';
import { readFrontmatter } from '../../../../../../src/learning/files.ts';
import { markdownTitle, parseRecordFilename, parseRecordStatus, parseTutorHtml } from '../../../../../../src/learning/model.ts';
import { fileAt, git, mainBranch } from '../git.ts';
import { type Candidate, SITE_REPO_PRIVATE, type SourceReader } from '../types.ts';

const RECORD_PATH = /^learning\/([^/]+)\/learning-records\/([^/]+)$/;
const LESSON_PATH = /^learning\/([^/]+)\/lessons\/[^/]+\.html$/;

/** A record's track and id ("<track>/NNNN-<slug>"), from its path. */
function recordAt(file: string): { track: string; id: string } | null {
  const m = RECORD_PATH.exec(file);
  const parsed = m && parseRecordFilename(m[2]);
  return m && parsed ? { track: m[1], id: `${m[1]}/${parsed.id}` } : null;
}

/** Whether a path is a Learning record or a Lesson: work this reader returns. */
export const isLearningSourcePath = (file: string) => recordAt(file) !== null || LESSON_PATH.test(file);

interface Change {
  sha: string;
  date: string;
  /** A (added) or M (modified); deletions don't matter here. */
  status: string;
  file: string;
}

/** Added and modified records and Lessons on `main`, oldest first. */
function changes(repoDir: string, main: string): Change[] {
  const out = git(repoDir, 'log', '--reverse', '--no-merges', '--no-renames', '--name-status', '--format=%x1e%H%x1f%cI', main, '--', 'learning/');
  return out
    .split('\x1e')
    .filter((r) => r.trim())
    .flatMap((r) => {
      const [head, ...lines] = r.split('\n');
      const [sha, date] = head.split('\x1f');
      return lines
        .map((l) => l.split('\t'))
        .filter(([status, file]) => (status === 'A' || status === 'M') && file && isLearningSourcePath(file))
        .map(([status, file]) => ({ sha, date: date.slice(0, 10), status, file }));
    });
}

/** A record's frontmatter and body; broken YAML reads as none (it's the content check's job). */
function record(text: string): { data: Record<string, unknown>; body: string } {
  try {
    return readFrontmatter(text);
  } catch {
    return { data: {}, body: text };
  }
}

/** The number of the record that replaced this one, when its `status` says it was superseded. */
const supersededNumber = (text: string | null) =>
  text === null ? undefined : parseRecordStatus(record(text).data.status)?.supersededBy;

/** Every record id in a Track at a commit. */
function recordIds(repoDir: string, rev: string, track: string): string[] {
  const dir = `learning/${track}/learning-records/`;
  return git(repoDir, 'ls-tree', '--name-only', rev, dir)
    .split('\n')
    .flatMap((file) => recordAt(file)?.id ?? []);
}

/** Whether a change is one this reader returns a Source for: a record or Lesson added, or a record newly superseded. */
function isSource(repoDir: string, c: Change, text: string): boolean {
  if (c.status === 'A') return true;
  if (!recordAt(c.file)) return false;
  return supersededNumber(text) !== undefined && supersededNumber(fileAt(repoDir, `${c.sha}^`, c.file)) === undefined;
}

/** "<sha>:<file>" for each record and Lesson on main that this reader returns a Source for. */
export function learningSourceFiles(repoDir: string): Set<string> {
  const main = mainBranch(repoDir);
  if (!main) return new Set();
  return new Set(
    changes(repoDir, main)
      .filter((c) => isSource(repoDir, c, fileAt(repoDir, c.sha, c.file) ?? ''))
      .map((c) => `${c.sha}:${c.file}`),
  );
}

const reader: SourceReader = {
  name: 'Learning records and Lessons',

  async read({ contentRoot, siteRepo }) {
    const main = mainBranch(contentRoot);
    if (!main) return { candidates: [] };

    const candidates: Candidate[] = [];
    const base = (c: Change, track: string, area: unknown, summary: string) => ({
      date: c.date,
      repo: siteRepo,
      paths: [c.file],
      summary,
      private: SITE_REPO_PRIVATE,
      notes: { track, ...(typeof area === 'string' && area.trim() ? { area: `${track}/${area.trim()}` } : {}) },
    });

    const lessonAdded = (c: Change, text: string): Candidate => {
      const { title, area } = parseTutorHtml(text);
      const track = c.file.split('/')[1];
      const found = base(c, track, area, title ?? path.basename(c.file));
      return { source: { commit: `${siteRepo}@${c.sha}` }, ...found, signals: [], notes: { ...found.notes, lesson: c.file } };
    };

    for (const c of changes(contentRoot, main)) {
      const text = fileAt(contentRoot, c.sha, c.file) ?? '';
      if (!isSource(contentRoot, c, text)) continue;
      const rec = recordAt(c.file);
      if (!rec) {
        candidates.push(lessonAdded(c, text));
        continue;
      }
      const supersededBy = supersededNumber(text);
      const { data, body } = record(text);
      const candidate: Candidate = {
        source: { record: rec.id },
        ...base(c, rec.track, data.area, markdownTitle(body) ?? rec.id),
        signals: c.status === 'M' ? ['superseded'] : [],
      };
      if (c.status === 'M') {
        const by = recordIds(contentRoot, c.sha, rec.track).find((id) => Number(id.split('/')[1].slice(0, 4)) === supersededBy);
        if (by) candidate.notes = { ...candidate.notes, supersededBy: by };
      }
      candidates.push(candidate);
    }
    return { candidates };
  },
};

export default reader;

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
// suggestions. A commit that only touches records and Lessons is left to this
// reader: this repo's git reader doesn't return it as well.
import path from 'node:path';
import { readFrontmatter } from '../../../../../../src/learning/files.ts';
import { markdownTitle, parseRecordFilename, parseRecordStatus, parseTutorHtml } from '../../../../../../src/learning/model.ts';
import { git, gitOk } from '../git.ts';
import type { Candidate, SourceReader } from '../types.ts';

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
  const out = git(repoDir, 'log', '--reverse', '--no-merges', '--no-renames', '--name-status', '--format=%x1e%H%x1f%aI', main, '--', 'learning/');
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

const show = (repoDir: string, rev: string, file: string) =>
  gitOk(repoDir, 'cat-file', '-e', `${rev}:${file}`) ? git(repoDir, 'show', `${rev}:${file}`) : undefined;

/** A record's frontmatter and body; broken YAML reads as none (it's the content check's job). */
function record(text: string): { data: Record<string, unknown>; body: string } {
  try {
    return readFrontmatter(text);
  } catch {
    return { data: {}, body: text };
  }
}

/** The number of the record that replaced this one, when its `status` says it was superseded. */
const supersededNumber = (text: string | undefined) =>
  text === undefined ? undefined : parseRecordStatus(record(text).data.status)?.supersededBy;

/** Every record id in a Track at a commit. */
function recordIds(repoDir: string, rev: string, track: string): string[] {
  const dir = `learning/${track}/learning-records/`;
  return git(repoDir, 'ls-tree', '--name-only', rev, dir)
    .split('\n')
    .flatMap((file) => recordAt(file)?.id ?? []);
}

const reader: SourceReader = {
  name: 'Learning records and Lessons',

  async read({ contentRoot, siteRepo }) {
    const main = gitOk(contentRoot, 'rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main') ? 'origin/main' : 'main';
    if (!gitOk(contentRoot, 'rev-parse', '--verify', '--quiet', main)) return { candidates: [] };

    const candidates: Candidate[] = [];
    const base = (c: Change, track: string, area: unknown, summary: string) => ({
      date: c.date,
      repo: siteRepo,
      paths: [c.file],
      summary,
      // The site is built and deployed from this repo, so it's public.
      private: false,
      notes: { track, ...(typeof area === 'string' && area.trim() ? { area: `${track}/${area.trim()}` } : {}) },
    });

    const lessonAdded = (c: Change, text: string): Candidate => {
      const { title, area } = parseTutorHtml(text);
      const track = c.file.split('/')[1];
      const found = base(c, track, area, title ?? path.basename(c.file));
      return { source: { commit: `${siteRepo}@${c.sha}` }, ...found, signals: [], notes: { ...found.notes, lesson: c.file } };
    };

    for (const c of changes(contentRoot, main)) {
      const text = show(contentRoot, c.sha, c.file) ?? '';
      const rec = recordAt(c.file);
      if (!rec) {
        if (c.status === 'A') candidates.push(lessonAdded(c, text));
        continue;
      }
      const supersededBy = supersededNumber(text);
      if (c.status === 'M' && (supersededBy === undefined || supersededNumber(show(contentRoot, `${c.sha}^`, c.file)) !== undefined)) continue;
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

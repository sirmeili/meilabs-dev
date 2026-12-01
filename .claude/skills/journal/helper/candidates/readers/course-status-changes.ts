// Course status changes in this repo's history, read with local git: every
// commit on main (origin's main when there's an origin) that changes a
// `courses/<slug>.md` file's `status`. Each is a `course: <slug>` Source flagged
// `course-status-change`, with notes.from and notes.to. A new Course isn't a
// change: /journal course offers its own Entry when it writes one.
//
// It reads the frontmatter of this repo's own Course files at each commit:
// site content, never code.
import { parse as parseYaml } from 'yaml';
import { git, gitOk, logCommits } from '../git.ts';
import type { Candidate, SourceReader } from '../types.ts';

const COURSE_FILE = /^courses\/([^/]+)\.md$/;

/** A Course file's `title` and `status` at a revision, or null when it isn't there or won't parse. */
function courseAt(repoDir: string, rev: string, file: string): { title?: string; status?: string } | null {
  if (!gitOk(repoDir, 'cat-file', '-e', `${rev}:${file}`)) return null;
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(git(repoDir, 'show', `${rev}:${file}`))?.[1] ?? '';
  try {
    const data: unknown = parseYaml(front);
    if (!data || typeof data !== 'object') return null;
    const { title, status } = data as Record<string, unknown>;
    return { title: typeof title === 'string' ? title : undefined, status: typeof status === 'string' ? status : undefined };
  } catch {
    return null;
  }
}

const reader: SourceReader = {
  name: 'Course status changes',

  async read({ contentRoot, siteRepo }) {
    const main = gitOk(contentRoot, 'rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main') ? 'origin/main' : 'main';
    if (!gitOk(contentRoot, 'rev-parse', '--verify', '--quiet', main)) {
      return { candidates: [], skipped: [{ what: 'Course status changes', reason: `no ${main} branch` }] };
    }

    const candidates: Candidate[] = [];
    for (const commit of logCommits(contentRoot, main).reverse()) {
      for (const file of commit.paths) {
        const slug = COURSE_FILE.exec(file)?.[1];
        if (!slug) continue;
        const before = courseAt(contentRoot, `${commit.sha}^`, file);
        const after = courseAt(contentRoot, commit.sha, file);
        if (!before?.status || !after?.status || before.status === after.status) continue;
        candidates.push({
          source: { course: slug },
          date: commit.date,
          repo: siteRepo,
          paths: [file],
          summary: `${after.title ?? slug}: ${before.status} → ${after.status}`,
          private: false,
          signals: ['course-status-change'],
          notes: { from: before.status, to: after.status },
        });
      }
    }
    return { candidates };
  },
};

export default reader;

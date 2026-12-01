// The candidates helper: every deterministic step of `/journal catch-up`
// before judgement starts. Prints JSON:
//
//   node .claude/skills/journal/helper/candidates.ts [--since 2026-10-02] [--clones ~/src] [--today 2026-11-30] [--content-root .]
//
//   {
//     "window":  {"start": "YYYY-MM-DD" | null, "end": "YYYY-MM-DD", "startChosenBy": "since" | "newest-entry-with-evidence" | "no-entry-with-evidence"},
//     "sources": [{"source": {"commit": "owner/repo@sha"}, "date", "repo", "paths", "summary", "private", "signals", "notes"?}, ...],
//     "skipped": [{"what", "reason"}, ...],
//     "courseStatusChanges": [{"course": "<slug>", "date", "from", "to"}, ...]
//   }
//
// `sources` holds every Source in the window that no Entry covers, oldest
// first. Covered = cited in `sources:` by any Entry in the content root
// (drafts too) or by a draft in an open PR from a journal/ branch.
// `courseStatusChanges` lists every Course status change in the window,
// covered or not; the uncovered ones are in `sources` too.
// The window starts at the newest `date` among Entries with a non-url Source
// (all history when there's none), or at --since, and ends on --today
// (default: today, local time).
//
// Each kind of Source comes from one reader in candidates/readers/. GitHub is
// reached only through the site's GitHub source (src/github/), set up as the
// build sets it up (src/config.ts); with the live source and no GITHUB_TOKEN,
// the `gh` login's token is used. Claude Code session transcripts are never read.
import path from 'node:path';
import { parseArgs } from 'node:util';
import { readBuildConfig, SITE_REPO } from '../../../../src/config.ts';
import { useGhLoginToken } from '../../../../src/github/gh-login.ts';
import { createGitHubSource } from '../../../../src/github/index.ts';
import { coverage } from './candidates/coverage.ts';
import { localEntries, openJournalDrafts } from './candidates/entries.ts';
import { loadReaders } from './candidates/readers.ts';
import type { Candidate, Skipped } from './candidates/types.ts';
import { chooseWindow, inWindow } from './candidates/window.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const { values } = parseArgs({
  options: {
    since: { type: 'string' },
    today: { type: 'string' },
    clones: { type: 'string' },
    'content-root': { type: 'string', default: process.cwd() },
  },
});
if (values.since !== undefined && !DAY.test(values.since)) fail(`--since must be YYYY-MM-DD, got "${values.since}"`);
if (values.today !== undefined && !DAY.test(values.today)) fail(`--today must be YYYY-MM-DD, got "${values.today}"`);

const env = { ...process.env };
useGhLoginToken(env);
const github = createGitHubSource(readBuildConfig(env).github);
const contentRoot = path.resolve(values['content-root']);
const siteRepo = `${SITE_REPO.owner}/${SITE_REPO.repo}`;

const entries = await localEntries(contentRoot);
const window = chooseWindow(entries, values.today ?? today(), values.since);
const covered = coverage([...entries, ...(await openJournalDrafts(github, siteRepo))]);

const inTheWindow: Candidate[] = [];
const skipped: Skipped[] = [];
for (const reader of await loadReaders()) {
  const found = await reader.read({ contentRoot, clonesDir: values.clones, siteRepo, window, github });
  inTheWindow.push(...found.candidates.filter((c) => inWindow(c.date, window)));
  skipped.push(...(found.skipped ?? []));
}
inTheWindow.sort((a, b) => a.date.localeCompare(b.date) || a.repo.localeCompare(b.repo));
const sources = inTheWindow.filter((c) => !covered(c));
const courseStatusChanges = inTheWindow
  .filter((c) => c.signals.includes('course-status-change'))
  .map((c) => ({ course: c.source.course, date: c.date, from: c.notes?.from, to: c.notes?.to }));

console.log(JSON.stringify({ window, sources, skipped, courseStatusChanges }, null, 2));

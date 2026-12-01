// /journal's candidates helper (spec #38, ticket #41): the deterministic half
// of `/journal catch-up`. It prints, as JSON, the window it looked in and every
// Source in it that no Entry covers yet.
//
// Each test builds a tiny copy of this repo in a temp folder (a git repo whose
// working tree is the content root, with Entries written into entries/) and a
// fixture GitHub source next to it, then runs the helper and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'candidates.ts');
const SITE = 'sirmeili/meilabs-dev';

interface Candidate {
  source: Record<string, string>;
  date: string;
  repo: string;
  paths: string[];
  summary: string;
  private: boolean;
  signals: string[];
}

interface Output {
  window: { start: string | null; end: string; startChosenBy: string };
  sources: Candidate[];
  skipped: unknown[];
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GITHUB_TOKEN', 'MEILABS_PRIVATE_TOKEN', 'MEILABS_CONTENT_ROOT']) {
    delete env[key];
  }
  return env;
}

function git(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}): string {
  const run = spawnSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args],
    { cwd, encoding: 'utf8', env: { ...cleanEnv(), ...env } },
  );
  if (run.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${run.stderr}`);
  return run.stdout.trim();
}

async function writeFiles(root: string, files: Record<string, string>): Promise<void> {
  for (const [file, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), text);
  }
}

/** A temp copy of this repo with no history yet, plus an empty fixture GitHub source and a home folder. */
async function site() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'journal-candidates-'));
  const root = path.join(dir, 'site');
  const github = path.join(dir, 'github');
  const home = path.join(dir, 'home');
  await mkdir(root);
  await mkdir(home);
  git(root, ['init', '-q']);
  await writeFiles(path.join(github, 'repos', ...SITE.split('/')), { 'repo.json': '{"visibility": "public"}' });

  return {
    root,
    github,
    home,

    /** Commits these files on the current branch, dated at noon UTC on `date`; returns the full sha. */
    async commit(date: string, message: string, files: Record<string, string> = { [`work/${message}.txt`]: message }) {
      await writeFiles(root, files);
      git(root, ['add', '-A']);
      const at = `${date}T12:00:00Z`;
      git(root, ['commit', '-q', '-m', message], { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at });
      return git(root, ['rev-parse', 'HEAD']);
    },

    /** Writes entries/<name>.md (not committed) with this frontmatter. */
    async entry(name: string, frontmatter: string) {
      await writeFiles(root, { [`entries/${name}.md`]: `---\n${frontmatter.trim()}\n---\nBody.\n` });
    },

    /** Runs the helper over this site with `today` as the run date. */
    candidates(today: string, ...args: string[]): Output {
      const run = spawnSync('node', [HELPER, '--content-root', root, '--today', today, ...args], {
        cwd: root,
        encoding: 'utf8',
        env: { ...cleanEnv(), HOME: home, MEILABS_GITHUB_SOURCE: 'fixture', MEILABS_GITHUB_FIXTURES: github },
      });
      if (run.status !== 0) throw new Error(`candidates failed (${run.status}): ${run.stderr}`);
      return JSON.parse(run.stdout) as Output;
    },
  };
}

const commitsIn = (out: Output) => out.sources.filter((s) => 'commit' in s.source).map((s) => s.summary);

describe('finding the work no Entry covers yet', () => {
  it('returns the uncovered commits in the window, and not the covered ones', async () => {
    const s = await site();
    await s.commit('2026-11-01', 'Before the window');
    const evidence = await s.commit('2026-11-10', 'Covered by an Entry');
    await s.commit('2026-11-12', 'Nobody wrote this up');
    await s.entry('2026-11-10-covered', `
title: Covered
date: 2026-11-10
kind: milestone
about: []
sources:
  - commit: ${SITE}@${evidence.slice(0, 7)}
`);

    const out = s.candidates('2026-11-20');

    expect(commitsIn(out)).toEqual(['Nobody wrote this up']);
    expect(out.sources[0]).toMatchObject({
      date: '2026-11-12',
      repo: SITE,
      paths: ['work/Nobody wrote this up.txt'],
      private: false,
      signals: [],
    });
    expect(out.sources[0].source.commit).toMatch(new RegExp(`^${SITE}@[0-9a-f]{40}$`));
  });

  it('counts a Source cited only by a draft Entry as covered', async () => {
    const s = await site();
    const parked = await s.commit('2026-11-10', 'Parked in a draft');
    await s.commit('2026-11-11', 'Still to write up');
    await s.entry('2026-11-09-older', `
title: Older
date: 2026-11-09
kind: note
about: []
sources:
  - issue: ${SITE}#1
`);
    await s.entry('2026-11-10-parked', `
title: Parked
date: 2026-11-10
kind: note
about: []
draft: true
sources:
  - commit: ${SITE}@${parked}
`);

    expect(commitsIn(s.candidates('2026-11-20', '--since', '2026-11-01'))).toEqual(['Still to write up']);
  });

  it('counts a Source cited by a draft in an open journal/ PR as covered', async () => {
    const s = await site();
    const inPr = await s.commit('2026-11-10', 'Drafted in an open PR');
    const inOtherPr = await s.commit('2026-11-11', 'Cited in a PR that isn’t /journal’s');
    await s.commit('2026-11-12', 'Not drafted anywhere');
    const draft = (sha: string) => `---\ntitle: X\ndate: 2026-11-10\nkind: note\nabout: []\ndraft: true\nsources:\n  - commit: ${SITE}@${sha.slice(0, 7)}\n---\n`;
    const repoDir = path.join(s.github, 'repos', ...SITE.split('/'));
    await writeFiles(repoDir, {
      'pulls.json': JSON.stringify([
        { number: 50, title: '/journal catch-up', state: 'open', headRef: 'journal/2026-11-19-catch-up', files: ['entries/2026-11-10-x.md'] },
        { number: 51, title: 'Something else', state: 'open', headRef: 'feature/x', files: ['entries/2026-11-11-y.md'] },
      ]),
      'branches/journal/2026-11-19-catch-up/entries/2026-11-10-x.md': draft(inPr),
      'branches/feature/x/entries/2026-11-11-y.md': draft(inOtherPr),
    });

    expect(commitsIn(s.candidates('2026-11-20', '--since', '2026-11-01'))).toEqual([
      'Cited in a PR that isn’t /journal’s',
      'Not drafted anywhere',
    ]);
  });

  it('leaves out commits that only add Entries: they’re /journal’s own output', async () => {
    const s = await site();
    await s.commit('2026-11-10', 'Real work');
    await s.commit('2026-11-11', 'Add drafts', { 'entries/2026-11-10-real-work.md': '---\ntitle: Real work\n---\n' });

    expect(commitsIn(s.candidates('2026-11-20', '--since', '2026-11-01'))).toEqual(['Real work']);
  });
});

describe('the window a run looks in', () => {
  it('starts at the newest Entry with evidence Sources, ignoring a newer note with none', async () => {
    const s = await site();
    await s.commit('2026-11-04', 'Before the evidence Entry');
    await s.commit('2026-11-06', 'After the evidence Entry');
    await s.commit('2026-11-16', 'After the note');
    await s.entry('2026-11-05-evidence', `
title: Evidence
date: 2026-11-05
kind: milestone
about: []
sources:
  - issue: ${SITE}#3
  - url: https://example.com/a
    title: A link
`);
    await s.entry('2026-11-15-thought', `
title: A thought
date: 2026-11-15
kind: note
about: []
sources:
  - url: https://example.com/b
    title: Only a link
`);
    await s.entry('2026-11-17-bare', `
title: Bare
date: 2026-11-17
kind: note
about: []
sources: []
`);

    const out = s.candidates('2026-11-20');

    expect(out.window).toEqual({ start: '2026-11-05', end: '2026-11-20', startChosenBy: 'newest-entry-with-evidence' });
    expect(commitsIn(out)).toEqual(['After the evidence Entry', 'After the note']);
  });

  it('covers all history when no Entry has evidence Sources', async () => {
    const s = await site();
    await s.commit('2026-10-02', 'The very first commit');

    const out = s.candidates('2026-11-20');

    expect(out.window).toEqual({ start: null, end: '2026-11-20', startChosenBy: 'no-entry-with-evidence' });
    expect(commitsIn(out)).toEqual(['The very first commit']);
  });

  it('starts at --since when it’s given, even with newer Entries', async () => {
    const s = await site();
    await s.commit('2026-10-01', 'Before --since');
    await s.commit('2026-10-03', 'Backfill ground');
    await s.commit('2026-11-21', 'After the run date');
    await s.entry('2026-11-10-newer', `
title: Newer
date: 2026-11-10
kind: milestone
about: []
sources:
  - issue: ${SITE}#4
`);

    const out = s.candidates('2026-11-20', '--since', '2026-10-02');

    expect(out.window).toEqual({ start: '2026-10-02', end: '2026-11-20', startChosenBy: 'since' });
    expect(commitsIn(out)).toEqual(['Backfill ground']);
  });
});

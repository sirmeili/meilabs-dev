// /journal's candidates helper (spec #38, ticket #41): the deterministic half
// of `/journal catch-up`. It prints, as JSON, the window it looked in and every
// Source in it that no Entry covers yet.
//
// Each test builds a tiny copy of this repo in a temp folder (a git repo whose
// working tree is the content root, with Entries written into entries/) and a
// fixture GitHub source next to it, then runs the helper and reads its JSON.
import { spawnSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, git, writeFiles } from '../support/git.ts';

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
  notes?: Record<string, string>;
}

interface Output {
  window: { start: string | null; end: string; startChosenBy: string };
  sources: Candidate[];
  skipped: unknown[];
  courseStatusChanges: { course: string; date: string; from: string; to: string }[];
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

    /** Runs git in the site repo, dated at noon UTC on `date` for anything that commits. */
    git(date: string, ...args: string[]) {
      const at = `${date}T12:00:00Z`;
      return git(root, args, { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at });
    },

    /** Pushes these branches to the site's origin (a bare repo next to it, made on first use). */
    publish(...branches: string[]) {
      const origin = path.join(dir, 'origin.git');
      if (!git(root, ['remote']).split('\n').includes('origin')) {
        git(dir, ['init', '-q', '--bare', origin]);
        git(root, ['remote', 'add', 'origin', origin]);
      }
      git(root, ['push', '-q', 'origin', ...branches]);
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

describe('closed wayfinder issues', () => {
  it('returns closed issues with a wayfinder:* label, and not open ones or other issues', async () => {
    const s = await site();
    const issue = (number: number, title: string, state: string, labels: string[], closedAt?: string) => ({
      number, title, state, labels, author: 'sirmeili', createdAt: '2026-11-01T09:00:00Z', ...(closedAt ? { closedAt } : {}),
    });
    await writeFiles(path.join(s.github, 'repos', ...SITE.split('/')), {
      'issues.json': JSON.stringify([
        issue(21, 'Grilling: which threads the backfill goes deeper on', 'closed', ['wayfinder:grilling'], '2026-11-12T18:00:00Z'),
        issue(22, 'Research: still open', 'open', ['wayfinder:research']),
        issue(23, 'A closed bug', 'closed', ['bug'], '2026-11-12T18:00:00Z'),
        issue(24, 'Grilled before the window', 'closed', ['wayfinder:grilling'], '2026-10-01T18:00:00Z'),
        issue(25, 'Already written up', 'closed', ['wayfinder:prototype'], '2026-11-13T18:00:00Z'),
      ]),
    });
    await s.entry('2026-11-02-start', `
title: Start
date: 2026-11-02
kind: note
about: []
sources:
  - issue: ${SITE}#25
`);

    const out = s.candidates('2026-11-20');

    expect(out.sources).toEqual([
      {
        source: { issue: `${SITE}#21` },
        date: '2026-11-12',
        repo: SITE,
        paths: [],
        summary: 'Grilling: which threads the backfill goes deeper on',
        private: false,
        signals: [],
      },
    ]);
  });
});

describe('signals that suggest a dead end', () => {
  it('flags a revert, and the commit it reverts', async () => {
    const s = await site();
    const tried = await s.commit('2026-11-05', 'Add a flaky cache');
    s.git('2026-11-06', 'revert', '--no-edit', tried);
    await s.commit('2026-11-07', 'Ordinary work');

    const out = s.candidates('2026-11-20', '--since', '2026-11-01');

    expect(out.sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Add a flaky cache', ['revert']],
      ['Revert "Add a flaky cache"', ['revert']],
      ['Ordinary work', []],
    ]);
  });

  it('flags a revert whose subject alone says so, as a squash-merged revert PR writes it', async () => {
    const s = await site();
    await s.commit('2026-11-05', 'Revert "Speed up the build" (#12)');
    await s.commit('2026-11-07', 'Ordinary work');

    expect(s.candidates('2026-11-20', '--since', '2026-11-01').sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Revert "Speed up the build" (#12)', ['revert']],
      ['Ordinary work', []],
    ]);
  });

  it('flags the commits of a branch on origin that main moved on from over 30 days ago, and leaves out local-only branches', async () => {
    const s = await site();
    await s.commit('2026-10-01', 'Base');
    s.git('2026-10-01', 'switch', '-q', '-c', 'spike/risky');
    await s.commit('2026-10-05', 'Try the risky idea');
    s.git('2026-10-05', 'switch', '-q', 'main');
    s.git('2026-10-02', 'switch', '-q', '-c', 'worktree-agent-old');
    await s.commit('2026-10-02', 'Local only, long ago');
    s.git('2026-10-02', 'switch', '-q', 'main');
    s.git('2026-10-06', 'switch', '-q', '-c', 'feature/merged');
    await s.commit('2026-10-06', 'Merged work');
    s.git('2026-10-07', 'switch', '-q', 'main');
    s.git('2026-10-07', 'merge', '-q', '--no-ff', '-m', 'Merge feature/merged', 'feature/merged');
    await s.commit('2026-10-08', 'Main moves on');
    s.git('2026-10-08', 'switch', '-q', '-c', 'feature/half-done');
    await s.commit('2026-10-09', 'Half done');
    s.git('2026-10-09', 'switch', '-q', 'main');
    s.publish('main', 'spike/risky', 'feature/merged');

    const out = s.candidates('2026-11-20', '--since', '2026-10-01');

    expect(out.sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Base', []],
      ['Try the risky idea', ['abandoned-branch']],
      ['Merged work', []],
      ['Main moves on', []],
    ]);
    expect(out.sources[1].notes).toEqual({ branch: 'spike/risky' });
    expect(out.skipped).toEqual([
      { what: 'branch feature/half-done', reason: 'not merged into main yet' },
      { what: 'branch worktree-agent-old', reason: 'not merged into main yet' },
    ]);
  });

  it('doesn’t flag a branch that was squash-merged into main', async () => {
    const s = await site();
    await s.commit('2026-10-01', 'Base');
    s.git('2026-10-01', 'switch', '-q', '-c', 'feature/squashed');
    await s.commit('2026-10-05', 'Squashed work', { 'work/squashed.txt': 'done\n' });
    s.git('2026-10-06', 'switch', '-q', 'main');
    s.git('2026-10-06', 'merge', '-q', '--squash', 'feature/squashed');
    s.git('2026-10-06', 'commit', '-q', '-m', 'Squashed work (#7)');
    await s.commit('2026-10-08', 'Main moves on');
    s.publish('main', 'feature/squashed');

    const out = s.candidates('2026-11-20', '--since', '2026-10-01');

    expect(out.sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Base', []],
      ['Squashed work (#7)', []],
      ['Main moves on', []],
    ]);
    expect(out.skipped).toEqual([]);
  });

  it('doesn’t flag a branch on origin paused less than 30 days ago: going quiet isn’t a dead end', async () => {
    const s = await site();
    await s.commit('2026-11-01', 'Base');
    s.git('2026-11-01', 'switch', '-q', '-c', 'feature/paused');
    await s.commit('2026-11-02', 'Paused for now');
    s.git('2026-11-02', 'switch', '-q', 'main');
    await s.commit('2026-11-05', 'Main moves on');
    s.publish('main', 'feature/paused');

    const out = s.candidates('2026-11-20', '--since', '2026-11-01');

    expect(out.sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Base', []],
      ['Main moves on', []],
    ]);
    expect(out.skipped).toEqual([{ what: 'branch feature/paused', reason: 'not merged into main yet' }]);
  });
});

describe('Course status changes', () => {
  const course = (status: string) =>
    `---\ntitle: Evals in practice\nkind: course\nprovider: Example Academy\nurl: https://example.com/evals\nstatus: ${status}\ntracks: []\n---\nVerdict.\n`;
  const coursesIn = (out: Output) => out.sources.filter((s) => 'course' in s.source);

  it('returns a status change in the window with from → to, and not an older one', async () => {
    const s = await site();
    await s.commit('2026-10-20', 'Add the evals course', { 'courses/evals.md': course('planned') });
    await s.commit('2026-10-25', 'Start the evals course', { 'courses/evals.md': course('in-progress') });
    await s.commit('2026-11-08', 'Fix a typo in the verdict', { 'courses/evals.md': course('in-progress').replace('Verdict.', 'Verdict!') });
    await s.commit('2026-11-10', 'Finish the evals course', { 'courses/evals.md': course('finished') });

    const out = s.candidates('2026-11-20', '--since', '2026-11-01');

    expect(coursesIn(out)).toEqual([
      {
        source: { course: 'evals' },
        date: '2026-11-10',
        repo: SITE,
        paths: ['courses/evals.md'],
        summary: 'Evals in practice: in-progress → finished',
        private: false,
        signals: ['course-status-change'],
        notes: { from: 'in-progress', to: 'finished' },
      },
    ]);
  });

  it('counts a change covered only by an Entry citing the Course dated on or after it', async () => {
    const s = await site();
    await s.commit('2026-11-01', 'Add the evals course', { 'courses/evals.md': course('planned') });
    await s.commit('2026-11-03', 'Start the evals course', { 'courses/evals.md': course('in-progress') });
    await s.commit('2026-11-10', 'Finish the evals course', { 'courses/evals.md': course('finished') });
    await s.entry('2026-11-03-started', `
title: Started the evals course
date: 2026-11-03
kind: note
about: []
sources:
  - course: evals
`);

    expect(coursesIn(s.candidates('2026-11-20', '--since', '2026-11-01')).map((c) => c.notes)).toEqual([
      { from: 'in-progress', to: 'finished' },
    ]);

    await s.entry('2026-11-10-finished', `
title: Finished the evals course
date: 2026-11-10
kind: milestone
about: []
sources:
  - course: evals
`);
    expect(coursesIn(s.candidates('2026-11-20', '--since', '2026-11-01'))).toEqual([]);
  });

  it('lists every Course status change in the window with from → to, covered or not', async () => {
    const s = await site();
    await s.commit('2026-10-20', 'Add the evals course', { 'courses/evals.md': course('planned') });
    await s.commit('2026-10-25', 'Start the evals course', { 'courses/evals.md': course('in-progress') });
    await s.commit('2026-11-03', 'Finish the evals course', { 'courses/evals.md': course('finished') });
    await s.commit('2026-11-04', 'Add the rust book', { 'courses/rust.md': course('planned').replace('Evals in practice', 'The Rust book') });
    await s.commit('2026-11-12', 'Drop the rust book', { 'courses/rust.md': course('abandoned').replace('Evals in practice', 'The Rust book') });
    await s.entry('2026-11-03-finished', `
title: Finished the evals course
date: 2026-11-03
kind: milestone
about: []
sources:
  - course: evals
`);

    const out = s.candidates('2026-11-20', '--since', '2026-11-01');

    expect(out.courseStatusChanges).toEqual([
      { course: 'evals', date: '2026-11-03', from: 'in-progress', to: 'finished' },
      { course: 'rust', date: '2026-11-12', from: 'planned', to: 'abandoned' },
    ]);
    expect(coursesIn(out).map((c) => c.source)).toEqual([{ course: 'rust' }]);
  });
});

describe('what it never reads', () => {
  it('never reads Claude Code session transcripts, even one dated in the window', async () => {
    const s = await site();
    await s.commit('2026-11-10', 'Real work');
    const transcripts = path.join(s.home, '.claude', 'projects', s.root.replaceAll(path.sep, '-'));
    await writeFiles(transcripts, {
      'session-1.jsonl': `${JSON.stringify({
        timestamp: '2026-11-11T10:00:00Z',
        message: `TRANSCRIPT-ONLY: shipped ${SITE}#99 and commit ${SITE}@abcdef1234567`,
      })}\n`,
    });
    await chmod(transcripts, 0o000);

    const out = s.candidates('2026-11-20', '--since', '2026-11-01');
    await chmod(transcripts, 0o700);

    expect(out.sources.map((c) => c.summary)).toEqual(['Real work']);
    expect(JSON.stringify(out)).not.toMatch(/TRANSCRIPT-ONLY|#99|abcdef1/);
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

  it('dates a commit by when it was committed, not when it was first written', async () => {
    const s = await site();
    await writeFiles(s.root, { 'work/rebased.txt': 'x' });
    git(s.root, ['add', '-A']);
    git(s.root, ['commit', '-q', '-m', 'Written before the window, rebased into it'], {
      GIT_AUTHOR_DATE: '2026-10-20T12:00:00Z',
      GIT_COMMITTER_DATE: '2026-11-05T12:00:00Z',
    });

    const out = s.candidates('2026-11-20', '--since', '2026-11-01');

    expect(out.sources.map((c) => [c.summary, c.date])).toEqual([['Written before the window, rebased into it', '2026-11-05']]);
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

// /journal's candidates helper (spec #38, ticket #43): Learning records and
// Lessons as Sources. A new record, or one whose `status` changed to
// superseded, comes back as a `record:` Source; a new Lesson comes back as the
// commit that added it, with its Track and Area. A commit that only adds or
// edits records and Lessons isn't returned as a commit too: the record or
// Lesson stands for it.
//
// Each test builds a tiny copy of this repo in a temp folder (a git repo whose
// working tree is the content root) with an empty fixture GitHub source next
// to it, then runs the helper and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, git, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'candidates.ts');
const SITE = 'sirmeili/meilabs-dev';
const RECORDS = 'learning/agentic-engineering/learning-records';
const LESSONS = 'learning/agentic-engineering/lessons';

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

const record = (title: string, frontmatter = 'area: testing-ai-written-code') => `---\n${frontmatter}\n---\n# ${title}\n\nWhy.\n`;
const lesson = (title: string, area: string) =>
  `<!doctype html>\n<html><head><meta name="area" content="${area}"><title>${title}</title></head><body><h1>${title}</h1></body></html>\n`;

async function site() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'journal-learning-'));
  const root = path.join(dir, 'site');
  const github = path.join(dir, 'github');
  await mkdir(root);
  git(root, ['init', '-q']);
  await writeFiles(path.join(github, 'repos', ...SITE.split('/')), { 'repo.json': '{"visibility": "public"}' });

  return {
    root,

    /** Commits these files on main, dated at noon UTC on `date`; returns the full sha. */
    async commit(date: string, message: string, files: Record<string, string>) {
      await writeFiles(root, files);
      git(root, ['add', '-A']);
      const at = `${date}T12:00:00Z`;
      git(root, ['commit', '-q', '-m', message], { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at });
      return git(root, ['rev-parse', 'HEAD']);
    },

    async entry(name: string, frontmatter: string) {
      await writeFiles(root, { [`entries/${name}.md`]: `---\n${frontmatter.trim()}\n---\nBody.\n` });
    },

    candidates(today: string, ...args: string[]): Candidate[] {
      const run = spawnSync('node', [HELPER, '--content-root', root, '--today', today, ...args], {
        cwd: root,
        encoding: 'utf8',
        env: { ...cleanEnv(), HOME: dir, MEILABS_GITHUB_SOURCE: 'fixture', MEILABS_GITHUB_FIXTURES: github },
      });
      if (run.status !== 0) throw new Error(`candidates failed (${run.status}): ${run.stderr}`);
      return (JSON.parse(run.stdout) as { sources: Candidate[] }).sources;
    },
  };
}

describe('Learning records as Sources', () => {
  it('returns a new Learning record as a record Source, with its Track and Area', async () => {
    const s = await site();
    await s.commit('2026-11-10', 'Record that green tests aren’t enough', {
      [`${RECORDS}/0001-green-is-not-enough.md`]: record('Green tests aren’t enough'),
    });

    expect(s.candidates('2026-11-20', '--since', '2026-11-01')).toEqual([
      {
        source: { record: 'agentic-engineering/0001-green-is-not-enough' },
        date: '2026-11-10',
        repo: SITE,
        paths: [`${RECORDS}/0001-green-is-not-enough.md`],
        summary: 'Green tests aren’t enough',
        private: false,
        signals: [],
        notes: { track: 'agentic-engineering', area: 'agentic-engineering/testing-ai-written-code' },
      },
    ]);
  });

  it('returns a record whose status changed to superseded, flagged as a change of mind', async () => {
    const s = await site();
    await s.commit('2026-10-10', 'Record a belief', { [`${RECORDS}/0001-green-means-done.md`]: record('Green means done') });
    await s.commit('2026-11-05', 'Fix a typo in a record', {
      [`${RECORDS}/0001-green-means-done.md`]: record('Green means done.'),
    });
    await s.commit('2026-11-12', 'Change my mind about green tests', {
      [`${RECORDS}/0001-green-means-done.md`]: record('Green means done', 'area: testing-ai-written-code\nstatus: superseded by LR-0002'),
      [`${RECORDS}/0002-a-test-counts-once-it-failed.md`]: record('A test counts once it has failed'),
    });

    const out = s.candidates('2026-11-20', '--since', '2026-11-01');
    const records = out.filter((c) => 'record' in c.source);

    expect(records.map((c) => [c.source, c.date, c.summary, c.signals])).toEqual([
      [{ record: 'agentic-engineering/0001-green-means-done' }, '2026-11-12', 'Green means done', ['superseded']],
      [{ record: 'agentic-engineering/0002-a-test-counts-once-it-failed' }, '2026-11-12', 'A test counts once it has failed', []],
    ]);
    // The typo fix isn't a change of mind: it comes back as a plain commit, and the superseding commit doesn't.
    expect(out.filter((c) => 'commit' in c.source).map((c) => [c.summary, c.signals])).toEqual([['Fix a typo in a record', []]]);
    expect(records[0].notes).toEqual({
      track: 'agentic-engineering',
      area: 'agentic-engineering/testing-ai-written-code',
      supersededBy: 'agentic-engineering/0002-a-test-counts-once-it-failed',
    });
  });
});

describe('the date of a record', () => {
  it('is the day the commit that added it was committed, not first written', async () => {
    const s = await site();
    await writeFiles(s.root, { [`${RECORDS}/0001-rebased.md`]: record('Rebased into the window') });
    git(s.root, ['add', '-A']);
    git(s.root, ['commit', '-q', '-m', 'Record a belief'], { GIT_AUTHOR_DATE: '2026-10-20T12:00:00Z', GIT_COMMITTER_DATE: '2026-11-05T12:00:00Z' });

    expect(s.candidates('2026-11-20', '--since', '2026-11-01').map((c) => [c.source, c.date])).toEqual([
      [{ record: 'agentic-engineering/0001-rebased' }, '2026-11-05'],
    ]);
  });
});

describe('records and the commits that add them', () => {
  it('doesn’t return a record an Entry already cites, nor the commit that added it', async () => {
    const s = await site();
    await s.commit('2026-11-10', 'Record an old belief', { [`${RECORDS}/0001-written-up.md`]: record('Written up') });
    await s.commit('2026-11-11', 'Record a new belief', { [`${RECORDS}/0002-not-yet.md`]: record('Not yet') });
    await s.entry('2026-11-10-written-up', `
title: Written up
date: 2026-11-10
kind: milestone
about: []
draft: true
sources:
  - record: agentic-engineering/0001-written-up
`);

    expect(s.candidates('2026-11-20', '--since', '2026-11-01').map((c) => c.source)).toEqual([
      { record: 'agentic-engineering/0002-not-yet' },
    ]);
  });

  it('still returns a commit that adds a record alongside other work, as well as the record', async () => {
    const s = await site();
    const sha = await s.commit('2026-11-10', 'Add the eval harness and record why', {
      'src/evals.ts': 'export {};\n',
      [`${RECORDS}/0001-evals-are-tests.md`]: record('Evals are tests', 'area: evals'),
    });

    const found = s.candidates('2026-11-20', '--since', '2026-11-01').map((c) => [c.source, c.summary]);

    expect(found).toHaveLength(2);
    expect(found).toEqual(
      expect.arrayContaining([
        [{ commit: `${SITE}@${sha}` }, 'Add the eval harness and record why'],
        [{ record: 'agentic-engineering/0001-evals-are-tests' }, 'Evals are tests'],
      ]),
    );
  });
});

describe('commits that only edit records and Lessons', () => {
  it('returns a commit that edits a record or a Lesson without making a Source of it', async () => {
    const s = await site();
    await s.commit('2026-10-10', 'Record a belief and teach it', {
      [`${RECORDS}/0001-green-means-done.md`]: record('Green means done'),
      [`${LESSONS}/0001-red-then-green.html`]: lesson('Red, then green', 'testing-ai-written-code'),
    });
    const recordEdit = await s.commit('2026-11-05', 'Sharpen the reasons in a record', {
      [`${RECORDS}/0001-green-means-done.md`]: record('Green means done', 'area: testing-ai-written-code\nstatus: active'),
    });
    const lessonEdit = await s.commit('2026-11-06', 'Rework the red-green lesson', {
      [`${LESSONS}/0001-red-then-green.html`]: lesson('Red, then green, then refactor', 'testing-ai-written-code'),
    });

    expect(s.candidates('2026-11-20', '--since', '2026-11-01').map((c) => [c.source, c.summary])).toEqual([
      [{ commit: `${SITE}@${recordEdit}` }, 'Sharpen the reasons in a record'],
      [{ commit: `${SITE}@${lessonEdit}` }, 'Rework the red-green lesson'],
    ]);
  });

  it('returns a commit that adds a record and edits another, as well as the new record', async () => {
    const s = await site();
    await s.commit('2026-10-10', 'Record a belief', { [`${RECORDS}/0001-green-means-done.md`]: record('Green means done') });
    const sha = await s.commit('2026-11-05', 'Add a record and touch up an old one', {
      [`${RECORDS}/0001-green-means-done.md`]: record('Green means done!'),
      [`${RECORDS}/0002-evals-are-tests.md`]: record('Evals are tests'),
    });

    const found = s.candidates('2026-11-20', '--since', '2026-11-01').map((c) => c.source);

    expect(found).toHaveLength(2);
    expect(found).toEqual(expect.arrayContaining([{ commit: `${SITE}@${sha}` }, { record: 'agentic-engineering/0002-evals-are-tests' }]));
  });
});

describe('Lessons as Sources', () => {
  it('returns a new Lesson as the commit that added it, with its Track and Area', async () => {
    const s = await site();
    const sha = await s.commit('2026-11-14', 'Add a lesson on red-green', {
      [`${LESSONS}/0001-red-then-green.html`]: lesson('Red, then green', 'testing-ai-written-code'),
    });

    expect(s.candidates('2026-11-20', '--since', '2026-11-01')).toEqual([
      {
        source: { commit: `${SITE}@${sha}` },
        date: '2026-11-14',
        repo: SITE,
        paths: [`${LESSONS}/0001-red-then-green.html`],
        summary: 'Red, then green',
        private: false,
        signals: [],
        notes: {
          track: 'agentic-engineering',
          area: 'agentic-engineering/testing-ai-written-code',
          lesson: `${LESSONS}/0001-red-then-green.html`,
        },
      },
    ]);
  });
});

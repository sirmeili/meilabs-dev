// /journal's candidates helper over the repos that Project and Prototype stubs
// name (spec #38, ticket #42). A stub's repo is read from a local clone under
// --clones when there is one (matched by its remote URL), else through the
// GitHub source when it's public; a private repo with no clone is skipped.
//
// Each test builds a content root with stubs (no git history of its own, so
// this repo's reader adds nothing), a fixture GitHub source, and a clones
// folder, then runs the helper and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, git, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'candidates.ts');
const SITE = 'sirmeili/meilabs-dev';

interface Output {
  sources: { source: Record<string, string>; date: string; repo: string; paths: string[]; summary: string; private: boolean; signals: string[]; notes?: Record<string, string> }[];
  skipped: { what: string; reason: string }[];
}

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'journal-stub-repos-'));
  const root = path.join(dir, 'site');
  const github = path.join(dir, 'github');
  const clones = path.join(dir, 'clones');
  await mkdir(root);
  await mkdir(clones);
  await writeFiles(path.join(github, 'repos', ...SITE.split('/')), { 'repo.json': '{"visibility": "public"}' });

  return {
    root,

    /** Writes a stub, e.g. stub('projects/lab.yaml', 'repo: sirmeili/lab\nprivate: true'). */
    async stub(file: string, yaml: string) {
      await writeFiles(root, { [file]: `${yaml.trim()}\n` });
    },

    /** Puts a repo in the fixture GitHub source. */
    async onGitHub(repo: string, files: Record<string, string>) {
      await writeFiles(path.join(github, 'repos', ...repo.split('/')), files);
    },

    /** Makes a clone under the clones folder whose origin is `remote`; returns a committer for it. */
    async clone(folder: string, remote: string) {
      const cloneDir = path.join(clones, folder);
      await mkdir(cloneDir, { recursive: true });
      git(cloneDir, ['init', '-q']);
      git(cloneDir, ['remote', 'add', 'origin', remote]);
      return async (date: string, message: string, files: Record<string, string> = { [`src/${message}.ts`]: message }) => {
        await writeFiles(cloneDir, files);
        git(cloneDir, ['add', '-A']);
        const at = `${date}T12:00:00Z`;
        git(cloneDir, ['commit', '-q', '-m', message], { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at });
        return git(cloneDir, ['rev-parse', 'HEAD']);
      };
    },

    candidates(): Output {
      const run = spawnSync(
        'node',
        [HELPER, '--content-root', root, '--today', '2026-11-20', '--since', '2026-11-01', '--clones', clones],
        { cwd: root, encoding: 'utf8', env: { ...cleanEnv(), MEILABS_GITHUB_SOURCE: 'fixture', MEILABS_GITHUB_FIXTURES: github } },
      );
      if (run.status !== 0) throw new Error(`candidates failed (${run.status}): ${run.stderr}`);
      return JSON.parse(run.stdout) as Output;
    },
  };
}

describe('the repos Project and Prototype stubs name', () => {
  it('lists a private repo with no local clone as skipped', async () => {
    const s = await setup();
    await s.stub('projects/lab.yaml', 'repo: sirmeili/secret-lab\nprivate: true');

    const out = s.candidates();

    expect(out.sources).toEqual([]);
    expect(out.skipped).toContainEqual({ what: 'sirmeili/secret-lab (projects/lab.yaml)', reason: 'private, and no local clone' });
  });

  it('reads a private repo from its local clone, matched by remote URL, and flags its commits private', async () => {
    const s = await setup();
    await s.stub('projects/lab.yaml', 'repo: sirmeili/secret-lab\nprivate: true');
    const commit = await s.clone('lab-checkout', 'git@github.com:SirMeili/Secret-Lab.git');
    await commit('2026-10-20', 'Before the window');
    const sha = await commit('2026-11-05', 'Try the secret thing', { 'src/thing.ts': 'x', 'meilabs.yaml': 'name: Lab\nsummary: S\nstatus: active\n' });
    await s.clone('unrelated', 'https://github.com/sirmeili/other.git').then((c) => c('2026-11-06', 'Not a stub repo'));

    const out = s.candidates();

    expect(out.sources).toEqual([
      {
        source: { commit: `sirmeili/secret-lab@${sha}` },
        date: '2026-11-05',
        repo: 'sirmeili/secret-lab',
        paths: ['meilabs.yaml', 'src/thing.ts'],
        summary: 'Try the secret thing',
        private: true,
        signals: [],
        notes: { project: 'lab' },
      },
    ]);
    expect(out.skipped.filter((x) => x.what.includes('secret-lab'))).toEqual([]);
  });

  it('dates a clone’s commit by when it was committed, as GitHub does', async () => {
    const s = await setup();
    await s.stub('projects/lab.yaml', 'repo: sirmeili/lab');
    await s.clone('lab', 'https://github.com/sirmeili/lab.git');
    const cloneDir = path.join(path.dirname(s.root), 'clones', 'lab');
    await writeFiles(cloneDir, { 'src/rebased.ts': 'x' });
    git(cloneDir, ['add', '-A']);
    git(cloneDir, ['commit', '-q', '-m', 'Rebased into the window'], {
      GIT_AUTHOR_DATE: '2026-10-20T12:00:00Z',
      GIT_COMMITTER_DATE: '2026-11-05T12:00:00Z',
    });

    expect(s.candidates().sources.map((c) => [c.summary, c.date])).toEqual([['Rebased into the window', '2026-11-05']]);
  });

  it('reads a public repo with no local clone through the GitHub source', async () => {
    const s = await setup();
    await s.stub('prototypes/widget.yaml', 'repo: sirmeili/widget');
    await s.onGitHub('sirmeili/widget', {
      'repo.json': '{"visibility": "public"}',
      'files/meilabs.yaml': 'name: Widget\nquestion: Q?\nsummary: S\nverdict: open\n',
      'commits.json': JSON.stringify([
        { sha: 'a'.repeat(40), message: 'Old work', date: '2026-10-10T10:00:00Z', paths: ['x.ts'] },
        { sha: 'b'.repeat(40), message: 'Build the widget\n\nWith a body.', date: '2026-11-10T10:00:00Z', paths: ['b.ts', 'a.ts'] },
      ]),
    });

    const out = s.candidates();

    expect(out.sources).toEqual([
      {
        source: { commit: `sirmeili/widget@${'b'.repeat(40)}` },
        date: '2026-11-10',
        repo: 'sirmeili/widget',
        paths: ['a.ts', 'b.ts'],
        summary: 'Build the widget',
        private: false,
        signals: [],
        notes: { prototype: 'widget' },
      },
    ]);
  });

  it('flags an abandoned Project and a refuted Prototype, with the stub’s fields winning over the meilabs file', async () => {
    const s = await setup();
    await s.stub('projects/gone.yaml', 'repo: sirmeili/gone\nstatus: abandoned');
    await s.stub('prototypes/nope.yaml', 'repo: sirmeili/nope\nprivate: true\nverdict: refuted');
    await s.onGitHub('sirmeili/gone', {
      'repo.json': '{"visibility": "public"}',
      'files/meilabs.yaml': 'name: Gone\nsummary: S\nstatus: active\n',
      'commits.json': JSON.stringify([{ sha: 'c'.repeat(40), message: 'Last try', date: '2026-11-08T10:00:00Z', paths: ['x.ts'] }]),
    });
    const commit = await s.clone('nope', 'https://github.com/sirmeili/nope');
    await commit('2026-11-09', 'Disprove it', { 'meilabs.yaml': 'name: Nope\nquestion: Q?\nsummary: S\nverdict: open\n' });

    const out = s.candidates();

    expect(out.sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Last try', ['status-abandoned']],
      ['Disprove it', ['verdict-refuted']],
    ]);
  });

  it('never reads a private clone’s files: its signals come from the stub alone', async () => {
    const s = await setup();
    await s.stub('prototypes/hush.yaml', 'repo: sirmeili/hush\nprivate: true');
    const commit = await s.clone('hush', 'https://github.com/sirmeili/hush');
    await commit('2026-11-09', 'Disprove it quietly', { 'meilabs.yaml': 'name: Hush\nquestion: Q?\nsummary: S\nverdict: refuted\n' });

    expect(s.candidates().sources.map((c) => [c.summary, c.signals])).toEqual([['Disprove it quietly', []]]);
  });

  it('flags a revert in a clone, and the commit it reverts', async () => {
    const s = await setup();
    await s.stub('projects/lab.yaml', 'repo: sirmeili/lab');
    const commit = await s.clone('lab', 'https://github.com/sirmeili/lab.git');
    const tried = await commit('2026-11-05', 'Add a flaky cache');
    const cloneDir = path.join(path.dirname(s.root), 'clones', 'lab');
    git(cloneDir, ['revert', '--no-edit', tried], { GIT_AUTHOR_DATE: '2026-11-06T12:00:00Z', GIT_COMMITTER_DATE: '2026-11-06T12:00:00Z' });
    await commit('2026-11-07', 'Ordinary work');

    expect(s.candidates().sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Add a flaky cache', ['revert']],
      ['Revert "Add a flaky cache"', ['revert']],
      ['Ordinary work', []],
    ]);
  });

  it('flags a revert read through the GitHub source, by its body or only its subject, and the commit it reverts', async () => {
    const s = await setup();
    await s.stub('prototypes/widget.yaml', 'repo: sirmeili/widget');
    await s.onGitHub('sirmeili/widget', {
      'repo.json': '{"visibility": "public"}',
      'commits.json': JSON.stringify([
        { sha: 'a'.repeat(40), message: 'Try a new parser', date: '2026-11-05T10:00:00Z', paths: ['parse.ts'] },
        { sha: 'b'.repeat(40), message: `Back out the parser\n\nThis reverts commit ${'a'.repeat(40)}.`, date: '2026-11-06T10:00:00Z', paths: ['parse.ts'] },
        { sha: 'c'.repeat(40), message: 'Revert "Speed up the build" (#12)', date: '2026-11-07T10:00:00Z', paths: ['build.ts'] },
        { sha: 'd'.repeat(40), message: 'Ordinary work', date: '2026-11-08T10:00:00Z', paths: ['x.ts'] },
      ]),
    });

    expect(s.candidates().sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Try a new parser', ['revert']],
      ['Back out the parser', ['revert']],
      ['Revert "Speed up the build" (#12)', ['revert']],
      ['Ordinary work', []],
    ]);
  });
});

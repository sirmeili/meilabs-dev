// /journal's candidates helper over the repos that Project and Prototype stubs
// name (spec #38, ticket #42). A stub's repo is read from a local clone under
// --clones when there is one (matched by its remote URL), else through the
// GitHub source when it's public; a private repo with no clone is skipped.
//
// Each test builds a content root with stubs (no git history of its own, so
// this repo's reader adds nothing), a fixture GitHub source, and a clones
// folder, then runs the helper and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'candidates.ts');
const SITE = 'sirmeili/meilabs-dev';

interface Output {
  sources: { source: Record<string, string>; date: string; repo: string; paths: string[]; summary: string; private: boolean; signals: string[]; notes?: Record<string, string> }[];
  skipped: { what: string; reason: string }[];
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
    await s.stub('prototypes/nope.yaml', 'repo: sirmeili/nope\nprivate: true');
    await s.onGitHub('sirmeili/gone', {
      'repo.json': '{"visibility": "public"}',
      'files/meilabs.yaml': 'name: Gone\nsummary: S\nstatus: active\n',
      'commits.json': JSON.stringify([{ sha: 'c'.repeat(40), message: 'Last try', date: '2026-11-08T10:00:00Z', paths: ['x.ts'] }]),
    });
    const commit = await s.clone('nope', 'https://github.com/sirmeili/nope');
    await commit('2026-11-09', 'Disprove it', { 'meilabs.yaml': 'name: Nope\nquestion: Q?\nsummary: S\nverdict: refuted\n' });

    const out = s.candidates();

    expect(out.sources.map((c) => [c.summary, c.signals])).toEqual([
      ['Last try', ['status-abandoned']],
      ['Disprove it', ['verdict-refuted']],
    ]);
  });
});

// /project-page's check helper (spec #88, ticket #89): what a Project's
// Handoff and page are missing. It reads the Project's repo only through the
// site's GitHub source, and the Stub from the working tree.
//
// Each test builds a content root with Stubs and image files, a fixture GitHub
// source beside it, then runs the helper and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'check.ts');

interface Output {
  id: string;
  repo: string;
  stub: boolean;
  private: boolean | null;
  unreadable?: string;
  handoff: { missing: string[] } | null;
  page: { missing: string[] };
}

const EVERY_PAGE_PART = ['tagline', 'chips', 'links', 'spec', 'steps', 'surfaces', 'screenshots', 'sketch', 'wordmark', 'bench'];
const EVERY_HANDOFF_ITEM = ['meilabs-file', 'milestones', 'roadmap', 'stats', 'agents-note'];

const MEILABS_FILE = 'name: Lab\nsummary: S\nstatus: active\n';
const SET_UP_MEILABS_FILE = `${MEILABS_FILE}roadmap: 7\nstats:\n  - { value: "90%", label: coverage gate in CI }\n`;
const AGENTS_NOTE = '# AGENTS.md\n\n## Rules\n\n### meilabs.dev\n\nThis repo appears on meilabs.dev through `meilabs.yaml`.\n';

/** A Stub's `page:` block with every section written, naming images in projects/lab/. */
const FULL_PAGE = `
page:
  kicker: Project // 02 · Software
  tagline: A *lab*.
  wordmark: wordmark.svg
  chips: [{ name: server, state: Built }]
  links: [{ label: Docs, url: https://example.com/docs }]
  sketch:
    image: sketch.svg
    screenshots:
      - { image: web.png, alt: Web, box: { x: 0, y: 0, w: 100, h: 100 } }
  spec: [{ key: Kind, value: Web app }]
  steps: [{ title: Tap, body: It reads., footer: 'Input: tag' }]
  surfaces:
    - name: Web app
      kind: Browser
      body: The app.
      screenshot: { image: web.png, alt: Web app }
  bench:
    quote: the issue is the contract.
    paragraph: Each change starts as an issue.
`;
const FULL_PAGE_IMAGES = { 'projects/lab/wordmark.svg': '<svg/>', 'projects/lab/sketch.svg': '<svg/>', 'projects/lab/web.png': 'png' };

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'project-page-check-'));
  const root = path.join(dir, 'site');
  const github = path.join(dir, 'github');
  await mkdir(root);
  await mkdir(github);

  return {
    /** Writes files under the content root: a Stub, its images. */
    async site(files: Record<string, string>) {
      await writeFiles(root, files);
    },

    /** Puts a repo in the fixture GitHub source. */
    async onGitHub(repo: string, files: Record<string, string>) {
      await writeFiles(path.join(github, 'repos', ...repo.split('/')), files);
    },

    run(args: string[]) {
      return spawnSync('node', [HELPER, '--content-root', root, ...args], {
        cwd: root,
        encoding: 'utf8',
        env: { ...cleanEnv(), MEILABS_GITHUB_SOURCE: 'fixture', MEILABS_GITHUB_FIXTURES: github },
      });
    },

    check(...args: string[]): Output {
      const run = this.run(args);
      if (run.status !== 0) throw new Error(`check failed (${run.status}): ${run.stderr}`);
      return JSON.parse(run.stdout) as Output;
    },
  };
}

describe('a Project with no Stub', () => {
  it('reports every page part missing, and every Handoff item its repo lacks', async () => {
    const s = await setup();
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab', '--repo', 'sirmeili/lab')).toEqual({
      id: 'lab',
      repo: 'sirmeili/lab',
      stub: false,
      private: false,
      handoff: { missing: EVERY_HANDOFF_ITEM },
      page: { missing: EVERY_PAGE_PART },
    });
  });

  it('needs --repo, since only a Stub names the repo', async () => {
    const s = await setup();

    const run = s.run(['lab']);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('projects/lab.yaml');
    expect(run.stderr).toContain('--repo');
  });
});

describe('a fully set-up Project', () => {
  it('reports nothing missing', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', {
      'repo.json': '{"visibility": "public"}',
      'files/meilabs.yaml': SET_UP_MEILABS_FILE,
      'files/AGENTS.md': AGENTS_NOTE,
      'milestones.json': JSON.stringify([{ number: 1, title: 'M1 Server core', state: 'closed' }]),
    });

    expect(s.check('lab')).toEqual({
      id: 'lab',
      repo: 'sirmeili/lab',
      stub: true,
      private: false,
      handoff: { missing: [] },
      page: { missing: [] },
    });
  });
});

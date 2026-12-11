// /project-page's check helper (spec #88, ticket #89; its Custom sections
// list, spec #96, ticket #105): what a Project's Handoff and page are missing. It reads the Project's repo only through the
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
  page: { missing: string[]; custom: { heading: string | null; anchor: string | null; layout: string | null }[] };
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
    featured: [1, 2, 3, 4]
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
      // With no Surfaces there are no screenshots to miss, and with no screenshots no Sketch.
      page: { missing: EVERY_PAGE_PART.filter((part) => part !== 'screenshots' && part !== 'sketch'), custom: [] },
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
      page: { missing: [], custom: [] },
    });
  });
});

describe('a partly set-up Project', () => {
  it('reports `roadmap:` missing when the repo has milestones but no Roadmap', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', {
      'repo.json': '{"visibility": "public"}',
      'files/meilabs.yaml': `${MEILABS_FILE}stats:\n  - { value: 3, label: releases }\n`,
      'files/AGENTS.md': AGENTS_NOTE,
      'milestones.json': JSON.stringify([{ number: 1, title: 'M1 Server core', state: 'closed' }]),
    });

    expect(s.check('lab').handoff).toEqual({ missing: ['roadmap'] });
  });

  it('reports the milestones and the AGENTS.md note missing when the repo has neither', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', {
      'repo.json': '{"visibility": "public"}',
      'files/meilabs.yaml': SET_UP_MEILABS_FILE,
      'files/AGENTS.md': '# AGENTS.md\n\nmeilabs.dev is mentioned, but there is no meilabs.dev note.\n',
    });

    expect(s.check('lab').handoff).toEqual({ missing: ['milestones', 'agents-note'] });
  });

  it('counts a written `build-log:` in place of milestones, for a repo with nothing to turn into them', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': 'repo: sirmeili/lab' });
    await s.onGitHub('sirmeili/lab', {
      'repo.json': '{"visibility": "public"}',
      'files/meilabs.yaml': `${SET_UP_MEILABS_FILE}build-log:\n  - { name: First print, status: Built }\n`,
      'files/AGENTS.md': AGENTS_NOTE,
    });

    expect(s.check('lab').handoff).toEqual({ missing: [] });
  });
});

describe('a Stub with some sections written', () => {
  it('reports only the parts it doesn’t write, and a part whose image isn’t in the image folder', async () => {
    const s = await setup();
    await s.site({
      'projects/lab.yaml': `
repo: sirmeili/lab
page:
  kicker: Project // 02 · Software
  tagline: A *lab*.
  wordmark: wordmark.svg
  chips: [{ name: server, state: Built }]
  surfaces:
    - name: Web app
      kind: Browser
      body: The app.
      screenshot: { image: web.png, alt: Web app }
    - name: CLI
      kind: Terminal
      body: The CLI.
  bench:
    quote: the issue is the contract.
`,
      'projects/lab/wordmark.svg': '<svg/>',
      'projects/lab/web.png': 'png',
    });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}', 'files/meilabs.yaml': SET_UP_MEILABS_FILE });

    expect(s.check('lab').page).toEqual({ missing: ['links', 'spec', 'steps', 'sketch', 'bench'], custom: [] });
  });

  it('leaves a Surface without a screenshot to the Owner, but reports screenshots missing when no Surface has one', async () => {
    const s = await setup();
    const stub = (screenshot: string) =>
      `repo: sirmeili/lab\npage:\n  surfaces:\n    - { name: CLI, kind: Terminal, body: The CLI. }\n    - { name: Web app, kind: Browser, body: The app.${screenshot} }\n`;
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    await s.site({ 'projects/lab.yaml': stub(', screenshot: { image: web.png, alt: Web app }'), 'projects/lab/web.png': 'png' });
    expect(s.check('lab').page.missing).not.toContain('screenshots');

    await s.site({ 'projects/lab.yaml': stub('') });
    expect(s.check('lab').page.missing).toContain('screenshots');
  });

  it('reports screenshots missing when one names an image that isn’t in the image folder', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE.replace('screenshot: { image: web.png', 'screenshot: { image: gone.png')}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page.missing).toEqual(['screenshots']);
  });

  it('reports no Sketch missing while there are no screenshots for it to wipe to', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': 'repo: sirmeili/lab\npage:\n  surfaces:\n    - { name: Scanner, kind: Hardware, body: The scanner. }\n' });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page.missing).not.toContain('sketch');
  });

  it('reports the Sketch missing when it names an image that isn’t in the image folder', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE.replace('image: sketch.svg', 'image: gone.svg')}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page.missing).toEqual(['sketch']);
  });

  it('reports the bench missing until its quote, paragraph and featured Decision records are all written', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE.replace('    featured: [1, 2, 3, 4]\n', '')}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page.missing).toEqual(['bench']);
  });

  it('reports the Wordmark missing when its file isn’t in the image folder', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE.replace('wordmark.svg', 'gone.svg')}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page).toEqual({ missing: ['wordmark'], custom: [] });
  });

  it('reports the tagline missing while the kicker is', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': 'repo: sirmeili/lab\npage:\n  tagline: A *lab*.\n' });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page.missing).toContain('tagline');
  });
});

describe('a Stub with Custom sections', () => {
  /** Custom sections in all three layouts, to follow FULL_PAGE's `page:` block. */
  const CUSTOM = `
  custom:
    - heading: Rendered with it
      note: 2 models
      layout: cards
      items:
        - [{ text: A *gear*. }, { link: { label: Gear, url: https://example.com/gear } }]
        - [{ text: A *hinge*. }]
    - heading: "C++ & Rust: What's Next?"
      layout: grid
      items: [{ name: Parser, value: done }]
    - heading: Why it exists
      layout: prose
      items: [{ text: It started as a *weekend* project. }]
`;

  async function fullPageWithCustom() {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE}${CUSTOM}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });
    return s;
  }

  it('lists each in Stub order by heading, its anchor on the page and its layout', async () => {
    const s = await fullPageWithCustom();

    expect(s.check('lab').page.custom).toEqual([
      { heading: 'Rendered with it', anchor: 'custom-rendered-with-it', layout: 'cards' },
      { heading: "C++ & Rust: What's Next?", anchor: 'custom-c-rust-what-s-next', layout: 'grid' },
      { heading: 'Why it exists', anchor: 'custom-why-it-exists', layout: 'prose' },
    ]);
  });

  it('never reports them missing: an otherwise full page has nothing missing', async () => {
    const s = await fullPageWithCustom();

    expect(s.check('lab').page.missing).toEqual([]);
  });

  it('a Stub with no custom: lists page.custom as []', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page.custom).toEqual([]);
  });

  it("still reports one the build would reject from what's there: no text heading means no anchor, and an unknown layout as written", async () => {
    const s = await setup();
    const custom = `
  custom:
    - layout: cards
      items: [[{ text: No heading. }]]
    - heading: [not, text]
      layout: grid
      items: [{ name: A }]
    - heading: Odd one
      layout: poster
      items: []
    - heading: No layout
      items: []
`;
    await s.site({ 'projects/lab.yaml': `repo: sirmeili/lab\n${FULL_PAGE}${custom}`, ...FULL_PAGE_IMAGES });
    await s.onGitHub('sirmeili/lab', { 'repo.json': '{"visibility": "public"}' });

    expect(s.check('lab').page.custom).toEqual([
      { heading: null, anchor: null, layout: 'cards' },
      { heading: null, anchor: null, layout: 'grid' },
      { heading: 'Odd one', anchor: 'custom-odd-one', layout: 'poster' },
      { heading: 'No layout', anchor: 'custom-no-layout', layout: null },
    ]);
  });
});

describe("a Stub that isn't valid YAML", () => {
  it('fails cleanly, naming the Stub and pointing at the content check', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': 'repo: sirmeili/lab\npage: [unclosed\n' });

    const run = s.run(['lab']);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('projects/lab.yaml');
    expect(run.stderr).toContain('npm run check:content');
    expect(run.stderr).not.toMatch(/\bat .+:\d+:\d+/);
  });
});

describe("RollCall's Stub, the worked example", () => {
  it('reports no page part missing', () => {
    const run = spawnSync('node', [HELPER, 'rollcall', '--content-root', repoRoot], {
      cwd: repoRoot,
      encoding: 'utf8',
      env: { ...cleanEnv(), MEILABS_GITHUB_SOURCE: 'fixture', MEILABS_GITHUB_FIXTURES: path.join(repoRoot, 'tests', 'fixtures', 'project-pages', 'github') },
    });

    expect(run.status, run.stderr).toBe(0);
    expect((JSON.parse(run.stdout) as Output).page).toEqual({ missing: [], custom: [] });
  });
});

describe('a private repo', () => {
  it('is reported private, and still checked through the GitHub source', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': 'repo: sirmeili/secret-lab\nprivate: true' });
    await s.onGitHub('sirmeili/secret-lab', {
      'repo.json': '{"visibility": "private"}',
      'files/meilabs.yaml': SET_UP_MEILABS_FILE,
      'files/AGENTS.md': AGENTS_NOTE,
    });

    const out = s.check('lab');

    expect(out.private).toBe(true);
    expect(out.handoff).toEqual({ missing: ['milestones'] });
  });

  it('is reported private by GitHub when there is no Stub yet to mark it', async () => {
    const s = await setup();
    await s.onGitHub('sirmeili/secret-lab', { 'repo.json': '{"visibility": "private"}' });

    expect(s.check('lab', '--repo', 'sirmeili/secret-lab').private).toBe(true);
  });
});

describe('an unreadable repo', () => {
  it('is reported clearly, with no Handoff items, and the page still checked from the Stub', async () => {
    const s = await setup();
    await s.site({ 'projects/lab.yaml': 'repo: sirmeili/gone\nprivate: true\npage:\n  chips: [{ name: server, state: Built }]\n' });

    const out = s.check('lab');

    expect(out.unreadable).toBe("can't read GitHub repo sirmeili/gone: no repo.json in the fixture");
    expect(out.handoff).toBeNull();
    expect(out.private).toBe(true);
    expect(out.page.missing).not.toContain('chips');
  });

  it('says nothing of privacy when no Stub marks it', async () => {
    const s = await setup();

    const out = s.check('lab', '--repo', 'sirmeili/gone');

    expect(out.unreadable).toContain('sirmeili/gone');
    expect(out.private).toBeNull();
  });
});

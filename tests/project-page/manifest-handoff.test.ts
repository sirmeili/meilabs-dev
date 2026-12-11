// /project-page's 3D Mockup Viewer manifest helper (spec #120, ticket #127): when a Project's
// repo has a model but no 3D Mockup Viewer manifest for it, the manifest goes
// to the repo through a Handoff, so a later run can offer a Model view on the
// model's image. The helper writes that Handoff's manifest item: one more
// numbered section and its acceptance item for the Project page's Handoff, or
// a second Handoff holding only the manifest when the first was already given.
//
// Each test writes a clone holding the model's files and a list of drafted
// manifests, runs the helper and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'mockup-viewer-manifest.ts');

/** A case drawn in OpenSCAD: one part rendered from its .scad, one from an STL already in the repo. */
const CASE = {
  name: 'Lab case',
  up: 'z',
  parts: [
    { id: 'base', name: 'Case base', scad: { file: 'case.scad', defines: { part: 'base' } } },
    { id: 'lid', name: 'Lid', file: 'lid.stl' },
  ],
};
const CASE_FILES = { 'hardware/case/case.scad': 'cube(10);\n', 'hardware/case/lid.stl': 'solid lid\nendsolid lid\n' };

async function setup(files: Record<string, string> = CASE_FILES) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'project-page-manifest-'));
  const clone = path.join(dir, 'clone');
  await writeFiles(clone, { 'README.md': '# Lab\n', ...files });

  /** Runs the helper on `drafts` (written as JSON) with `args`, the clone's path added. */
  return async (drafts: unknown, args: string[]) => {
    await writeFiles(dir, { 'manifests.json': JSON.stringify(drafts) });
    return spawnSync('node', [HELPER, ...args, '--clone', clone, path.join(dir, 'manifests.json')], {
      cwd: dir,
      encoding: 'utf8',
      env: cleanEnv(),
    });
  };
}

const ITEM = ['--name', 'Lab', '--repo', 'sirmeili/lab', '--number', '3'];
const ALONE = ['--name', 'Lab', '--repo', 'sirmeili/lab', '--alone'];

const CASE_JSON = JSON.stringify(CASE, null, 2);

describe('the manifest as one more item in the Handoff', () => {
  it('is a numbered section holding the manifest, with its acceptance item', async () => {
    const helper = await setup();
    const run = await helper([{ path: 'hardware/case/manifest.json', manifest: CASE }], ITEM);

    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(JSON.parse(run.stdout)).toEqual({
      section: [
        '## 3. 3D Mockup Viewer manifest',
        '',
        "Lab's Project page can show its 3D model as a Model view: a live model a Visitor can turn, in place of its screenshot. meilabs.dev reads the model from a 3D Mockup Viewer manifest on this repo's `main`. Add it as `hardware/case/manifest.json`:",
        '',
        '```json',
        CASE_JSON,
        '```',
        '',
        "Each part's paths are relative to the manifest's folder, and each part's files are already in this repo.",
      ].join('\n'),
      acceptance: ['- [ ] Lab has its 3D Mockup Viewer manifest at `hardware/case/manifest.json`'],
    });
  });

  it('holds every manifest the run drafted, each with its own acceptance item', async () => {
    const helper = await setup({ ...CASE_FILES, 'hardware/stand/stand.stl': 'solid stand\nendsolid stand\n' });
    const STAND = { name: 'Lab stand', parts: [{ id: 'stand', file: 'stand.stl' }] };
    const run = await helper(
      [
        { path: 'hardware/case/manifest.json', manifest: CASE },
        { path: 'hardware/stand/manifest.json', manifest: STAND },
      ],
      ITEM,
    );

    expect(run.status).toBe(0);
    const out = JSON.parse(run.stdout) as { section: string; acceptance: string[] };
    expect(out.section).toBe(
      [
        '## 3. 3D Mockup Viewer manifests',
        '',
        "Lab's Project page can show its 3D models as Model views: live models a Visitor can turn, in place of their screenshots. meilabs.dev reads each model from a 3D Mockup Viewer manifest on this repo's `main`. Add them:",
        '',
        '`hardware/case/manifest.json`:',
        '',
        '```json',
        CASE_JSON,
        '```',
        '',
        '`hardware/stand/manifest.json`:',
        '',
        '```json',
        JSON.stringify(STAND, null, 2),
        '```',
        '',
        "Each part's paths are relative to its manifest's folder, and each part's files are already in this repo.",
      ].join('\n'),
    );
    expect(out.acceptance).toEqual([
      '- [ ] Lab has its 3D Mockup Viewer manifest at `hardware/case/manifest.json`',
      '- [ ] Lab has its 3D Mockup Viewer manifest at `hardware/stand/manifest.json`',
    ]);
  });
});

describe('the manifest in a second Handoff, when the first was already given', () => {
  it('holds only the manifest, numbered 1, in the Handoff template shape', async () => {
    const helper = await setup();
    const run = await helper([{ path: 'hardware/case/manifest.json', manifest: CASE }], ALONE);

    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(JSON.parse(run.stdout)).toEqual({
      title: "Lab's 3D Mockup Viewer manifest",
      body: [
        '## What',
        '',
        'The 3D Mockup Viewer manifest Lab (`sirmeili/lab`) needs for its Project page on meilabs.dev. meilabs.dev never changes another repo, so the Owner does this here: work through it in this repo, or hand it to a session here.',
        '',
        '## 1. 3D Mockup Viewer manifest',
        '',
        "Lab's Project page can show its 3D model as a Model view: a live model a Visitor can turn, in place of its screenshot. meilabs.dev reads the model from a 3D Mockup Viewer manifest on this repo's `main`. Add it as `hardware/case/manifest.json`:",
        '',
        '```json',
        CASE_JSON,
        '```',
        '',
        "Each part's paths are relative to the manifest's folder, and each part's files are already in this repo.",
        '',
        '## Acceptance criteria',
        '',
        '- [ ] Lab has its 3D Mockup Viewer manifest at `hardware/case/manifest.json`',
        "- [ ] Merged on Lab's default branch",
        '',
        '---',
        '_Generated by [Claude Code](https://claude.ai/code)_',
        '',
      ].join('\n'),
    });
  });

  it('names more than one manifest in its title, all in its one section', async () => {
    const helper = await setup({ ...CASE_FILES, 'hardware/stand/stand.stl': 'solid stand\nendsolid stand\n' });
    const run = await helper(
      [
        { path: 'hardware/case/manifest.json', manifest: CASE },
        { path: 'hardware/stand/manifest.json', manifest: { parts: [{ id: 'stand', file: 'stand.stl' }] } },
      ],
      ALONE,
    );

    expect(run.status).toBe(0);
    const out = JSON.parse(run.stdout) as { title: string; body: string };
    expect(out.title).toBe("Lab's 3D Mockup Viewer manifests");
    expect(out.body).toContain('## 1. 3D Mockup Viewer manifests');
    expect(out.body).not.toContain('## 2.');
  });
});

describe('paths the helper takes', () => {
  it('a manifest in a folder whose name starts with two dots', async () => {
    const helper = await setup({ '..models/case/lid.stl': 'solid lid\nendsolid lid\n' });
    const run = await helper([{ path: '..models/case/manifest.json', manifest: { parts: [{ id: 'lid', file: 'lid.stl' }] } }], ITEM);

    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
  });

  it('a part in another folder of the repo, relative to the manifest’s', async () => {
    const helper = await setup({ 'hardware/shared/hinge.stl': 'solid hinge\nendsolid hinge\n' });
    const run = await helper([{ path: 'hardware/case/manifest.json', manifest: { parts: [{ id: 'hinge', file: '../shared/hinge.stl' }] } }], ITEM);

    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
  });
});

describe('manifests the helper refuses', () => {
  const refuses = async (drafts: unknown, why: RegExp, args: string[] = ITEM) => {
    const helper = await setup();
    const run = await helper(drafts, args);
    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toMatch(why);
  };
  const at = (manifest: unknown, file = 'hardware/case/manifest.json') => [{ path: file, manifest }];

  it('a part the repo has no file for', () =>
    refuses(
      at({ parts: [{ id: 'lid', file: 'lid.stl' }, { id: 'feet', file: 'feet.stl', scad: { file: 'feet.scad' } }] }),
      /part feet.*feet\.stl and feet\.scad.*none is in the repo/,
    ));

  it('a part path that is absolute or a URL', async () => {
    await refuses(at({ parts: [{ id: 'lid', file: '/hardware/case/lid.stl' }] }), /part lid.*relative/);
    await refuses(at({ parts: [{ id: 'lid', file: 'https://example.com/lid.stl' }] }), /part lid.*relative/);
  });

  it('a part path that leaves the repo', () =>
    refuses(at({ parts: [{ id: 'lid', file: '../../../lid.stl' }] }), /part lid.*relative/));

  it('a manifest path outside the repo or not .json', async () => {
    await refuses(at(CASE, '../case/manifest.json'), /\.json path from the repo's root/);
    await refuses(at(CASE, 'hardware/../../case/manifest.json'), /\.json path from the repo's root/);
    await refuses(at(CASE, 'hardware/case/manifest.yaml'), /\.json path from the repo's root/);
  });

  it('a manifest with no parts', () => refuses(at({ name: 'Lab case' }), /no parts/));

  it('a part id twice', () =>
    refuses(at({ parts: [{ id: 'lid', file: 'lid.stl' }, { id: 'lid', scad: { file: 'case.scad' } }] }), /part id lid twice/));

  it('a part with no id', () => refuses(at({ parts: [{ file: 'lid.stl' }] }), /part 1 has no "id"/));

  it('a path twice', () => refuses([...at(CASE), ...at(CASE)], /in the list twice/));

  it('no list', () => refuses({ path: 'hardware/case/manifest.json', manifest: CASE }, /list/));

  it('neither a section number nor --alone, or both', async () => {
    await refuses(at(CASE), /--number <n> and --alone/, ['--name', 'Lab', '--repo', 'sirmeili/lab']);
    await refuses(at(CASE), /--number <n> and --alone/, [...ITEM, '--alone']);
  });
});

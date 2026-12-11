// /project-page's Custom section images helper (spec #96, tickets #107 and
// #108): which of a Custom section's images removing it would leave unnamed,
// and which of the images an update dropped no field names any more, so the
// skill deletes those and keeps the rest. An image is named by the fields the
// build's missing-image rule reads: every `image:` in `page:`, and `wordmark:`.
//
// Each test builds a content root with a Stub and its images, runs the helper
// and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'custom-images.ts');

async function site(files: Record<string, string>) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'project-page-custom-images-'));
  await writeFiles(root, files);
  return {
    run(args: string[]) {
      return spawnSync('node', [HELPER, '--content-root', root, ...args], { cwd: root, encoding: 'utf8', env: cleanEnv() });
    },
    images(...args: string[]) {
      const run = this.run(args);
      if (run.status !== 0) throw new Error(`custom-images failed (${run.status}): ${run.stderr}`);
      return JSON.parse(run.stdout) as unknown;
    },
  };
}

/** A Stub whose first Custom section names three images: one only it names, one a Surface names too, one the Wordmark. */
const STUB = `repo: sirmeili/lab
page:
  wordmark: wordmark.svg
  surfaces:
    - name: Web app
      kind: Browser
      body: The app.
      screenshot: { image: web.png, alt: Web app }
  custom:
    - heading: Rendered with it
      layout: cards
      items:
        - - { image: robot.png, alt: A robot, caption: web.png beside it }
          - { text: A *robot*. }
        - - { image: web.png, alt: The web app }
          - { link: { label: Robot, url: https://example.com/robot.png } }
        - - { image: wordmark.svg, alt: The wordmark }
    - heading: Why it exists
      layout: prose
      items:
        - { text: Because. }
        - { image: why.png, alt: Why, side: left }
`;
const IMAGES = {
  'projects/lab/wordmark.svg': '<svg/>',
  'projects/lab/web.png': 'png',
  'projects/lab/robot.png': 'png',
  'projects/lab/why.png': 'png',
};

describe('removing a Custom section', () => {
  it('deletes the images no other field names, and keeps each one another field names, with those fields', async () => {
    const s = await site({ 'projects/lab.yaml': STUB, ...IMAGES });

    expect(s.images('lab', 'custom-rendered-with-it')).toEqual({
      heading: 'Rendered with it',
      anchor: 'custom-rendered-with-it',
      delete: ['projects/lab/robot.png'],
      keep: [
        { image: 'projects/lab/web.png', namedBy: ['page.surfaces[0].screenshot.image'] },
        { image: 'projects/lab/wordmark.svg', namedBy: ['page.wordmark'] },
      ],
    });
  });

  it("deletes a prose section's image", async () => {
    const s = await site({ 'projects/lab.yaml': STUB, ...IMAGES });

    expect(s.images('lab', 'custom-why-it-exists')).toEqual({
      heading: 'Why it exists',
      anchor: 'custom-why-it-exists',
      delete: ['projects/lab/why.png'],
      keep: [],
    });
  });

  it('keeps an image another Custom section names', async () => {
    const stub = STUB.replace('image: why.png', 'image: robot.png');
    const s = await site({ 'projects/lab.yaml': stub, ...IMAGES });

    expect(s.images('lab', 'custom-why-it-exists')).toEqual({
      heading: 'Why it exists',
      anchor: 'custom-why-it-exists',
      delete: [],
      keep: [{ image: 'projects/lab/robot.png', namedBy: ['page.custom[0].items[0][0].image'] }],
    });
  });

  it('deletes an image the section names twice, once', async () => {
    const stub = STUB.replace('image: web.png, alt: The web app', 'image: robot.png, alt: The robot again');
    const s = await site({ 'projects/lab.yaml': stub, ...IMAGES });

    expect(s.images('lab', 'custom-rendered-with-it')).toMatchObject({ delete: ['projects/lab/robot.png'] });
  });

  it("lists nothing to delete for an image that isn't in the image folder", async () => {
    const { 'projects/lab/why.png': _gone, ...rest } = IMAGES;
    const s = await site({ 'projects/lab.yaml': STUB, ...rest });

    expect(s.images('lab', 'custom-why-it-exists')).toMatchObject({ delete: [], keep: [] });
  });
});

describe('images an update dropped', () => {
  it('deletes each one no field in the edited Stub names, and keeps each one a field still names, with those fields', async () => {
    // The update took robot.png and web.png out of the first section; web.png is still a Surface's screenshot.
    const edited = STUB.replace(/        - - \{ image: robot\.png[^\n]*\n[^\n]*\n        - - \{ image: web\.png[^\n]*\n[^\n]*\n/, '');
    const s = await site({ 'projects/lab.yaml': edited, ...IMAGES });

    expect(s.images('lab', '--dropped', 'robot.png', 'web.png')).toEqual({
      delete: ['projects/lab/robot.png'],
      keep: [{ image: 'projects/lab/web.png', namedBy: ['page.surfaces[0].screenshot.image'] }],
    });
  });

  it("keeps an image the update dropped from one place but the section still names in another", async () => {
    const s = await site({ 'projects/lab.yaml': STUB, ...IMAGES });

    expect(s.images('lab', '--dropped', 'robot.png')).toEqual({
      delete: [],
      keep: [{ image: 'projects/lab/robot.png', namedBy: ['page.custom[0].items[0][0].image'] }],
    });
  });

  it("lists nothing to delete for an image that isn't in the image folder", async () => {
    const s = await site({ 'projects/lab.yaml': STUB, ...IMAGES });

    expect(s.images('lab', '--dropped', 'gone.png')).toEqual({ delete: [], keep: [] });
  });
});

describe('an anchor no Custom section has', () => {
  it('fails, naming the anchors there are', async () => {
    const s = await site({ 'projects/lab.yaml': STUB, ...IMAGES });

    const run = s.run(['lab', 'custom-nope']);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('custom-nope');
    expect(run.stderr).toContain('custom-rendered-with-it');
    expect(run.stderr).toContain('custom-why-it-exists');
  });
});

describe('a Stub the build would reject', () => {
  it('fails, pointing at the content check', async () => {
    const s = await site({ 'projects/lab.yaml': STUB.replace('layout: prose', 'layout: poster'), ...IMAGES });

    const run = s.run(['lab', 'custom-rendered-with-it']);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('npm run check:content');
  });
});

describe('a Stub that isn\'t valid YAML', () => {
  it('fails cleanly, naming the Stub and pointing at the content check', async () => {
    const s = await site({ 'projects/lab.yaml': 'repo: sirmeili/lab\npage: [unclosed\n', ...IMAGES });

    const run = s.run(['lab', 'custom-rendered-with-it']);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('projects/lab.yaml');
    expect(run.stderr).toContain('npm run check:content');
    expect(run.stderr).not.toMatch(/\bat .+:\d+:\d+/);
  });
});

describe('no Stub', () => {
  it('fails, naming the Stub', async () => {
    const s = await site({});

    const run = s.run(['lab', 'custom-rendered-with-it']);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('projects/lab.yaml');
  });
});

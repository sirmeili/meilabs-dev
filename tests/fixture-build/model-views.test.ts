// Model views (#120): a live 3D model in place of a screenshot, the
// screenshot its poster. The model-views fixture's Turntable is public, its
// manifest on its repo's main branch; Plain has no Model view.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError, expectBuildWarning } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

const RAW_MANIFEST = 'https://raw.githubusercontent.com/sirmeili/turntable/main/hardware/case/manifest.json';

async function page(sitePath: string) {
  return (await buildFixture('model-views')).page(sitePath);
}

/** The Surface card with this name. */
function surface(doc: Document, name: string): Element {
  const card = [...doc.querySelectorAll('.surface-card')].find((c) => text(c.querySelector('.surface-name')) === name);
  if (!card) throw new Error(`no Surface named ${name}`);
  return card;
}

/** The text of every script the page runs: inline, or the built file it loads. */
async function scripts(sitePath: string): Promise<string[]> {
  const build = await buildFixture('model-views');
  const doc = await build.page(sitePath);
  return Promise.all(
    [...doc.querySelectorAll('script')].map((s) => {
      const src = s.getAttribute('src');
      return src ? readFile(path.join(build.outDir, src), 'utf8') : Promise.resolve(s.textContent ?? '');
    }),
  );
}

describe('a public Model view on a Surface (#121)', () => {
  it('shows the screenshot as its poster, with its alt text', async () => {
    const card = surface(await page('/projects/turntable/'), 'Case');
    const poster = card.querySelector('.model-view img');

    expect(poster?.getAttribute('alt')).toBe("The turntable's case");
    expect(poster?.getAttribute('src')).toMatch(/^\/projects\/turntable\/.+\.webp$/);
  });

  it('points the Model view at the manifest’s raw URL on the repo’s main branch', async () => {
    const card = surface(await page('/projects/turntable/'), 'Case');

    expect(card.querySelector('.model-view')?.getAttribute('data-src')).toBe(RAW_MANIFEST);
  });

  it('has an “Open in 3D ↗” link to the hosted viewer with its manifest', async () => {
    const card = surface(await page('/projects/turntable/'), 'Case');
    const link = [...card.querySelectorAll('a')].find((a) => text(a) === 'Open in 3D ↗');

    expect(link).toBeDefined();
    const href = new URL(link!.getAttribute('href')!);
    expect(href.origin + href.pathname).toBe('https://sirmeili.github.io/3d-mockup-viewer/openscad/viewer.html');
    expect(href.searchParams.get('manifest')).toBe(RAW_MANIFEST);
  });

  it('keeps a Cut-out poster a Cut-out', async () => {
    const card = surface(await page('/projects/turntable/'), 'Case, drawn');

    expect(card.querySelector('.model-view img')?.classList.contains('cutout')).toBe(true);
    expect(card.querySelector('.model-view')?.getAttribute('data-src')).toBe(RAW_MANIFEST);
  });

  it('loads the vendored viewer only on a page with a Model view', async () => {
    const withModel = await scripts('/projects/turntable/');
    const without = await scripts('/projects/plain/');

    expect(withModel.some((s) => s.includes('embedViewer'))).toBe(true);
    expect(without.some((s) => s.includes('embedViewer'))).toBe(false);
  });
});

/** A file as it is on a model-views fixture repo's main branch. */
const repoFile = (repo: string, file: string) =>
  readFile(path.join(import.meta.dirname, '..', 'fixtures', 'model-views', 'github', 'repos', ...repo.split('/'), 'branches', 'main', file));

describe('a private Model view on a Surface (#122)', () => {
  it('points the Model view at the build’s copy of the manifest, under the Project’s page', async () => {
    const card = surface(await page('/projects/vault/'), 'Lockbox');

    expect(card.querySelector('.model-view')?.getAttribute('data-src')).toBe('/projects/vault/models/hardware/lockbox/manifest.json');
  });

  it.each([
    ['hardware/lockbox/manifest.json'],
    ['hardware/lockbox/body.stl'],
    ['hardware/lockbox/parts/lid.stl'],
    ['hardware/shared/hinge.stl'],
  ])('copies %s into the output as it is, keeping its place in the repo', async (file) => {
    const build = await buildFixture('model-views');

    const copy = await readFile(path.join(build.outDir, 'projects', 'vault', 'models', file));

    expect(copy.equals(await repoFile('sirmeili/vault', file))).toBe(true);
  });

  it('copies no part the manifest omits', async () => {
    const build = await buildFixture('model-views');
    const copied = path.join(build.outDir, 'projects', 'vault', 'models', 'hardware', 'lockbox', 'body.stl');

    expect((await readFile(copied)).equals(await repoFile('sirmeili/vault', 'hardware/lockbox/body.stl'))).toBe(true);
    await expect(readFile(path.join(build.outDir, 'projects', 'vault', 'models', 'hardware', 'lockbox', 'ghost.stl'))).rejects.toThrow(/ENOENT/);
  });

  it.each([['cad/manifest.json'], ['cad/knob.scad'], ['cad/lib/common.scad'], ['cad/lib/shapes.scad'], ['cad/logo.svg']])(
    'copies %s for an OpenSCAD part: its source and what that includes, uses or imports',
    async (file) => {
      const build = await buildFixture('model-views');

      const copy = await readFile(path.join(build.outDir, 'projects', 'dial', 'models', file));

      expect(copy.equals(await repoFile('sirmeili/dial', file))).toBe(true);
    },
  );

  it('has no “Open in 3D ↗” link', async () => {
    const card = surface(await page('/projects/vault/'), 'Lockbox');

    expect(card.querySelector('.model-view')).not.toBeNull();
    expect([...card.querySelectorAll('a')].map(text)).not.toContain('Open in 3D ↗');
  });

  it('puts no URL into the private repo anywhere on the page', async () => {
    const html = (await page('/projects/vault/')).documentElement.outerHTML;

    expect(html).not.toMatch(/(?:github\.com|githubusercontent\.com)[^"'\s]*sirmeili\/vault/i);
    expect(html).not.toContain('3d-mockup-viewer/openscad/viewer.html?manifest');
  });
});

const LAMP_MANIFEST = 'https://raw.githubusercontent.com/sirmeili/lamp/main/hardware/shade/manifest.json';

/** The Custom section with this heading. */
function customSection(doc: Document, heading: string): Element {
  const section = [...doc.querySelectorAll('.custom-section')].find((s) => text(s.querySelector('.section-title')) === heading);
  if (!section) throw new Error(`no Custom section headed ${heading}`);
  return section;
}

describe('a public Model view in a Custom section (#123)', () => {
  it('makes a cards image the poster of a bare Model view, with its alt text and caption', async () => {
    const cards = customSection(await page('/projects/lamp/'), 'Parts');
    const figure = cards.querySelector('.custom-card:first-child .custom-image');
    const view = figure?.querySelector('.model-view');

    expect(view?.getAttribute('data-src')).toBe(LAMP_MANIFEST);
    expect(view?.getAttribute('data-look')).toBe('bare');
    expect(view?.querySelector('img')?.getAttribute('alt')).toBe("The lamp's shade");
    expect(text(figure?.querySelector('figcaption'))).toBe('The shade');
  });

  it('leaves a cards image without a model a plain image', async () => {
    const cards = customSection(await page('/projects/lamp/'), 'Parts');
    const figure = cards.querySelector('.custom-card:nth-child(2) .custom-image');

    expect(figure?.querySelector('img')?.getAttribute('alt')).toBe("The lamp's base");
    expect(figure?.querySelector('.model-view')).toBeNull();
  });

  it('makes the prose image the poster of a bare Model view that keeps its side', async () => {
    const prose = customSection(await page('/projects/lamp/'), 'The shade');
    const figure = prose.querySelector('.custom-prose-image');
    const view = figure?.querySelector('.model-view');

    expect(figure?.getAttribute('data-side')).toBe('left');
    expect(view?.getAttribute('data-src')).toBe(LAMP_MANIFEST);
    expect(view?.getAttribute('data-look')).toBe('bare');
    expect(view?.querySelector('img')?.getAttribute('alt')).toBe("A line drawing of the lamp's shade");
  });

  it('has an “Open in 3D ↗” link to the hosted viewer with its manifest', async () => {
    const doc = await page('/projects/lamp/');

    for (const heading of ['Parts', 'The shade']) {
      const link = [...customSection(doc, heading).querySelectorAll('.model-view a')].find((a) => text(a) === 'Open in 3D ↗');
      expect(link, heading).toBeDefined();
      expect(new URL(link!.getAttribute('href')!).searchParams.get('manifest')).toBe(LAMP_MANIFEST);
    }
  });

  it('loads the vendored viewer on a page whose only Model views are in Custom sections', async () => {
    expect((await scripts('/projects/lamp/')).some((s) => s.includes('embedViewer'))).toBe(true);
  });
});

describe('the vendored viewer', () => {
  it('is served by the site at the version the Model views load', async () => {
    const build = await buildFixture('model-views');
    const doc = await page('/projects/turntable/');
    const view = doc.querySelector('.model-view')!;
    const viewer = view.getAttribute('data-viewer')!;
    const embed = view.getAttribute('data-embed')!;

    const html = await readFile(path.join(build.outDir, viewer), 'utf8');
    expect(html).toContain('<meta name="mockup-viewer-version" content="0.3.0">');
    expect(viewer).toBe('/vendor/3d-mockup-viewer/0.3.0/openscad/viewer.html');
    expect(await readFile(path.join(build.outDir, embed), 'utf8')).toContain('export function embedViewer');
  });
});

describe('a Model view’s rules', () => {
  it('fails the build when a Surface screenshot has both a model and a frame, naming the Stub and the field', async () => {
    const error = await expectBuildError('a-surface-model-view-framed', 'invalid-page-block');

    expect(error.message).toContain('projects/framed-model.yaml');
    expect(error.message).toContain('page.surfaces[0].screenshot.model');
    expect(error.message).toContain('a Model view can’t have a frame');
  });

  it.each([
    ['no-manifest', 'hardware/manifest.json can\'t be read from sirmeili/no-manifest\'s main branch'],
    ['not-json', 'hardware/manifest.json isn\'t JSON'],
    ['missing-part', 'hardware/parts/lid.stl, named by hardware/manifest.json, can\'t be read'],
    ['missing-default-part', 'hardware/base.stl, named by hardware/manifest.json, can\'t be read'],
    ['missing-include', 'hardware/lib/missing.scad, named by hardware/knob.scad, can\'t be read'],
    ['outside-repo', 'hardware/manifest.json names ../../base.stl, which isn\'t a file in the repo'],
    ['part-url', 'hardware/manifest.json names https://example.com/base.stl, which isn\'t a file in the repo'],
  ])('fails the build when a private Model view’s files can’t be copied (%s), naming the Stub, the field and the file', async (id, problem) => {
    const error = await expectBuildError('a-private-model-view-unreadable', 'unreadable-model', `projects/${id}.yaml`);

    expect(error.message).toContain(`projects/${id}.yaml: page.surfaces[0].screenshot.model: ${problem}`);
    expect(error.message).not.toMatch(/githubusercontent|github\.com/);
  });

  it('fails the build on a model on a Sketch screenshot, naming the Stub and the field (#123)', async () => {
    const error = await expectBuildError('a-model-view-in-a-grid-or-on-the-sketch', 'invalid-page-block', 'page.sketch.screenshots[0].model: ');

    expect(error.message).toContain('projects/misplaced-model.yaml');
    expect(error.message).toMatch(/page\.sketch\.screenshots\[0\]\.model: [^;]*the Sketch takes no Model view/);
  });

  it('fails the build on a model in a grid row, which takes no image (#123)', async () => {
    const error = await expectBuildError('a-model-view-in-a-grid-or-on-the-sketch', 'invalid-page-block', 'page.custom[0].items[0].model: ');

    expect(error.message).toMatch(/page\.custom\[0\]\.items\[0\]\.model: [^;]*a grid row takes no image, so no Model view/);
  });
});

describe('a Model view’s warnings (#126)', () => {
  it('warns when a public Model view’s manifest isn’t on its repo’s main branch, naming the Stub, the field and the path', async () => {
    const warning = await expectBuildWarning('a-public-model-view-not-on-main', 'model-not-on-main');

    expect(warning.message).toContain(
      'projects/lost-model.yaml: page.surfaces[0].screenshot.model: hardware/manifest.json isn’t on sirmeili/lost-model’s main branch',
    );
  });

  it('still builds that page, with the screenshot as the poster', async () => {
    const doc = await (await buildFixture('a-public-model-view-not-on-main')).page('/projects/lost-model/');
    const card = surface(doc, 'Controller');

    expect(card.querySelector('.model-view img')?.getAttribute('alt')).toBe('A line drawing of the controller');
  });

  it('has no “Open in 3D ↗” link while the manifest isn’t on main', async () => {
    const doc = await (await buildFixture('a-public-model-view-not-on-main')).page('/projects/lost-model/');
    const card = surface(doc, 'Controller');

    expect([...card.querySelectorAll('a')].map(text)).not.toContain('Open in 3D ↗');
  });

  it('doesn’t warn for manifests that are on main', async () => {
    const build = await buildFixture('model-views');

    expect(build.passed).toBe(true);
    expect(build.warnings.filter((w) => w.rule === 'model-not-on-main')).toEqual([]);
  });

  it('warns when one page has more than 8 Model views, Surfaces and Custom sections together, naming the page and the count', async () => {
    const warning = await expectBuildWarning('a-page-with-too-many-model-views', 'too-many-model-views');

    expect(warning.message).toContain('projects/crowded.yaml');
    expect(warning.message).toContain('/projects/crowded/');
    expect(warning.message).toContain('9 Model views');
  });

  it('doesn’t warn for a page with 8 Model views', async () => {
    const build = await buildFixture('a-page-with-too-many-model-views');

    expect(build.warnings.filter((w) => w.rule === 'too-many-model-views').map((w) => w.message)).toEqual([
      expect.stringContaining('projects/crowded.yaml'),
    ]);
  });
});

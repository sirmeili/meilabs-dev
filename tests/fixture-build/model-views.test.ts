// Model views (#120): a live 3D model in place of a screenshot, the
// screenshot its poster. The model-views fixture's Turntable is public, its
// manifest on its repo's main branch; Plain has no Model view.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError } from '../support/fixture-build.ts';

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
});

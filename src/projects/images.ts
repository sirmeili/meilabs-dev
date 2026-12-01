// A Project's image folder: projects/<id>/ under the content root, beside its
// Stub. It holds every image the Stub's `page:` block names (./page.ts
// pageImages): Surface screenshots, the Sketch and its screenshots. The build
// reads them from here; nothing is fetched from GitHub at view time.
//
// This module only reads the files and checks they're there. Turning them
// into site images happens at page render (./site-images.ts), and an SVG
// meant to be inlined is read raw with readProjectImage.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { Finding } from '../build-rules/index.ts';
import { STUB_FOLDERS, type Project } from './model.ts';
import { pageImages } from './page.ts';

/** The image folder as the Owner sees it, relative to the content root: "projects/<id>/". */
export const imageFolder = (projectId: string) => `${STUB_FOLDERS.project}/${projectId}/`;

const imagePath = (contentRoot: string, projectId: string, file: string) =>
  path.join(contentRoot, STUB_FOLDERS.project, projectId, file);

/** An image's bytes, as the Owner saved it. The missing-image rule has already checked it's there. */
export function readProjectImage(contentRoot: string, projectId: string, file: string): Promise<Buffer> {
  return readFile(imagePath(contentRoot, projectId, file));
}

// --- Sketch colours (#66) ---
// The properties that colour an SVG, as attributes (fill="…") or CSS (fill: …).
const COLOUR_PROPS = 'fill|stroke|stop-color|flood-color|lighting-color|color';
const COLOUR_ATTR = new RegExp(`(?<![\\w-])(?:${COLOUR_PROPS})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'gi');
const COLOUR_CSS = new RegExp(`(?<![\\w-])(?:${COLOUR_PROPS})\\s*:\\s*([^;"'}<>]+)`, 'gi');
/** Values that follow the theme, or colour nothing. */
const THEMED = [/^(?:currentcolor|none|inherit|transparent|context-fill|context-stroke)$/i, /^var\(--[\w-]+\)$/, /^url\(#[\w-]+\)$/];

/** The fixed colour values an SVG colours with: anything not currentColor, a site colour variable or none. */
export function fixedColours(svg: string): string[] {
  const values = [
    ...[...svg.matchAll(COLOUR_ATTR)].map((m) => m[1] ?? m[2]),
    ...[...svg.matchAll(COLOUR_CSS)].map((m) => m[1]),
  ].map((v) => v.replace(/!important/i, '').trim());
  return [...new Set(values.filter((v) => !THEMED.some((ok) => ok.test(v))))];
}

/**
 * The fixed-colour rule: a Sketch may colour only with currentColor or the
 * site's colour variables, so it follows the theme. A missing Sketch is left
 * to the missing-image rule.
 */
export async function fixedColourSketch(contentRoot: string, project: Project): Promise<Finding[]> {
  const file = project.page?.sketch?.image;
  if (!file) return [];
  const svg = await readProjectImage(contentRoot, project.id, file).catch(() => undefined);
  if (!svg) return [];
  const fixed = fixedColours(svg.toString('utf8'));
  if (fixed.length === 0) return [];
  return [
    {
      rule: 'sketch-fixed-colour',
      message: `${STUB_FOLDERS.project}/${project.id}.yaml: page.sketch.image: ${imageFolder(project.id)}${file} colours with fixed values (${fixed.join(', ')}); use currentColor or the site's colour variables, such as var(--text-primary), so it follows the theme`,
    },
  ];
}

/**
 * The missing-image rule: every image a Project's `page:` block names must be
 * in its image folder. Names the Stub, the field and the file.
 */
export async function missingImages(contentRoot: string, project: Project): Promise<Finding[]> {
  if (!project.page) return [];
  const present = new Set(
    await readdir(path.join(contentRoot, STUB_FOLDERS.project, project.id)).catch(() => [] as string[]),
  );
  return pageImages(project.page)
    .filter(({ file }) => !present.has(file))
    .map(({ field, file }) => ({
      rule: 'missing-image',
      message: `${STUB_FOLDERS.project}/${project.id}.yaml: ${field}: ${file} isn't in the Project's image folder, ${imageFolder(project.id)}`,
    }));
}

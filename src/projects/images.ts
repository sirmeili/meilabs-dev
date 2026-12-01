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

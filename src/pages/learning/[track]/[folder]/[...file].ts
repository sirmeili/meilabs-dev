// A Track's lessons/, reference/ and assets/ files, published byte for byte at
// the same paths under /learning/<track>/, so a Lesson's relative links (to
// other Lessons, to reference/ and to ../assets/) keep working in its iframe.
import { readFile } from 'node:fs/promises';
import type { APIRoute, GetStaticPaths } from 'astro';
import { readBuildConfig } from '../../../../config.ts';
import { readTutorFiles } from '../../../../learning/files.ts';

export const getStaticPaths = (async () =>
  (await readTutorFiles(readBuildConfig().contentRoot)).map((f) => ({
    params: { track: f.track, folder: f.folder, file: f.file },
    props: { source: f.source },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => new Response(await readFile((props as { source: string }).source));

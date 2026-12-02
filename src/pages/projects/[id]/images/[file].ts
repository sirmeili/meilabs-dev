// The images a Project page shows, served from its image folder after the
// site's image processing (src/projects/site-images.ts). One file per image
// the Stub's `page:` block names.
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog } from '../../../../projects/catalog.ts';
import { pageImages } from '../../../../projects/page.ts';
import { processedImage, servedName } from '../../../../projects/site-images.ts';

export const getStaticPaths = (async () => {
  const { projects } = await getCatalog();
  return projects.flatMap((project) => {
    const files = new Set((project.page ? pageImages(project.page) : []).map((image) => image.file));
    return [...files].map((file) => ({ params: { id: project.id, file: servedName(file) }, props: { file } }));
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params, props }) =>
  new Response(await processedImage(params.id!, (props as { file: string }).file));

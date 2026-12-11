// A private Project's copy of its Model views' files (#122): each manifest
// and every file it needs, read from the repo's main branch when the site is
// built, at /projects/<id>/models/<path in the repo>, so the copy loads as the
// original does. src/projects/model-views.ts works out which files; a public
// Project's Model views load from its repo, so it has none here.
import type { APIRoute, GetStaticPaths } from 'astro';
import { readBuildConfig } from '../../../../config.ts';
import { createGitHubSource } from '../../../../github/index.ts';
import { getCatalog } from '../../../../projects/catalog.ts';
import { MODEL_BRANCH } from '../../../../projects/model-views.ts';

export const getStaticPaths = (async () => {
  const { projects } = await getCatalog();
  return projects.flatMap((project) => {
    const files = new Set(Object.values(project.models).flatMap((model) => model.files ?? []));
    return [...files].map((file) => ({ params: { id: project.id, file }, props: { repo: project.repo } }));
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params, props }) => {
  const { repo } = props as { repo: string };
  const bytes = await createGitHubSource(readBuildConfig().github).readFileBytes(repo, params.file!, { ref: MODEL_BRANCH });
  // The catalog read every one of these files already; one gone now is a bug, not something to ship without.
  if (!bytes) throw new Error(`a private Project's model file went missing while the site was built: /projects/${params.id}/models/${params.file}`);
  return new Response(bytes as Uint8Array<ArrayBuffer>);
};

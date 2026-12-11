// Model views (#120, ADR 0002): where each Model view a Project page names
// loads its model from, worked out when the catalog loads (./load.ts).
//
// A Stub's `model:` is a path to a 3D Mockup Viewer manifest in the
// Project's repo (./page.ts modelPath). By the repo's visibility:
//   public    the Visitor's browser loads the manifest from the repo's main
//             branch (its raw URL), and the page links "Open in 3D ↗" to the
//             hosted viewer with it.
//   private   the build copies the manifest and its part files into the site
//             under the Project's page, and the page loads that copy; no
//             link (#122).
//
// The page loads the model with the vendored, pinned release of 3D Mockup
// Viewer (MOCKUP_VIEWER below; public/vendor/3d-mockup-viewer/), in its
// compact embed, through embedViewer() from its embed.mjs
// (src/scripts/model-view.ts).
import type { GitHubSource } from '../github/index.ts';
import type { Finding } from '../build-rules/index.ts';
import type { Project } from './model.ts';
import { pageModels } from './page.ts';

/**
 * The vendored release of 3D Mockup Viewer, served from public/. A bump is a
 * new folder there and a new version here (its README says how).
 */
export const MOCKUP_VIEWER = (() => {
  const version = '0.3.0';
  const base = `/vendor/3d-mockup-viewer/${version}/`;
  return {
    version,
    /** The module with embedViewer(). */
    embed: `${base}embed.mjs`,
    /** The viewer page the embed shows: the OpenSCAD edition, which also renders parts given only as .scad. */
    viewer: `${base}openscad/viewer.html`,
  } as const;
})();

/** The branch a public model is read from. */
export const MODEL_BRANCH = 'main';

/** The hosted viewer "Open in 3D ↗" links to: always its latest release, which is fine for a link out. */
const HOSTED_VIEWER = 'https://sirmeili.github.io/3d-mockup-viewer/openscad/viewer.html';

/** A file's raw URL on a public repo's main branch. */
export const rawUrl = (repo: string, path: string) => `https://raw.githubusercontent.com/${repo}/${MODEL_BRANCH}/${path}`;

/** The hosted viewer showing a manifest. */
export function openIn3dUrl(manifestUrl: string): string {
  const url = new URL(HOSTED_VIEWER);
  url.searchParams.set('manifest', manifestUrl);
  return url.href;
}

/** Where one manifest's Model views load it from. */
export interface ResolvedModel {
  /** The manifest's path in the repo, as the Stub writes it. */
  manifest: string;
  /** The manifest's URL as the page loads it: absolute for a public repo, a site path for a copy. */
  src: string;
  /** The hosted viewer with this manifest, for a public repo; absent for a private one. */
  openIn3d?: string;
}

export interface ResolvedModels {
  /** By manifest path: two images naming one manifest share it. */
  models: Record<string, ResolvedModel>;
  errors: Finding[];
  warnings: Finding[];
}

/** Where each Model view the Project's page names loads its model from, and any problems with it. */
export async function resolveModels(project: Project, _github: GitHubSource): Promise<ResolvedModels> {
  const result: ResolvedModels = { models: {}, errors: [], warnings: [] };
  if (!project.page) return result;
  for (const { path } of pageModels(project.page)) {
    if (result.models[path]) continue;
    if (project.private) continue; // #122: copied by the build
    const src = rawUrl(project.repo, path);
    result.models[path] = { manifest: path, src, openIn3d: openIn3dUrl(src) };
  }
  return result;
}

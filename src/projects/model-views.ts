// Model views (#120, ADR 0002): where each Model view a Project page names
// loads its model from, worked out when the catalog loads (./load.ts).
//
// A Stub's `model:` is a path to a 3D Mockup Viewer manifest in the
// Project's repo (./page.ts modelPath). By the repo's visibility:
//   public    the Visitor's browser loads the manifest from the repo's main
//             branch (its raw URL), and the page links "Open in 3D ↗" to the
//             hosted viewer with it. A manifest that isn't on main only
//             warns (model-not-on-main): the page still builds, with no
//             link, and shows the poster when the model doesn't load.
//   private   the build reads the manifest and every file it needs from the
//             repo's main branch and copies them into the site under the
//             Project's page (/projects/<id>/models/<path in the repo>, by
//             src/pages/projects/[id]/models/[...file].ts), keeping their
//             places relative to each other, and the page loads that copy.
//             No link: the hosted viewer can't reach it. A file that can't
//             be read fails the build (unreadable-model).
//
// The page loads the model with the vendored, pinned release of 3D Mockup
// Viewer (MOCKUP_VIEWER below; public/vendor/3d-mockup-viewer/), in its
// compact embed, through embedViewer() from its embed.mjs
// (src/scripts/model-view.ts).
import type { GitHubSource } from '../github/index.ts';
import type { Finding } from '../build-rules/index.ts';
import path from 'node:path';
import { stubFile, type Project } from './model.ts';
import { pageModels } from './page.ts';

/**
 * The vendored release of 3D Mockup Viewer, served from public/. A bump is a
 * new folder there and a new version here (its README says how).
 */
export const MOCKUP_VIEWER = (() => {
  const base = '/vendor/3d-mockup-viewer/0.3.0/';
  return {
    /** The module with embedViewer(). */
    embed: `${base}embed.mjs`,
    /** The viewer page the embed shows: the OpenSCAD edition, which also renders parts given only as .scad. */
    viewer: `${base}openscad/viewer.html`,
  } as const;
})();

/** The branch a model is read from: by the Visitor's browser for a public repo, by the build for a private one. */
export const MODEL_BRANCH = 'main';

/** The hosted viewer "Open in 3D ↗" links to: always its latest release, which is fine for a link out. */
const HOSTED_VIEWER = 'https://sirmeili.github.io/3d-mockup-viewer/openscad/viewer.html';

/** A file's raw URL on a public repo's main branch. */
const rawUrl = (repo: string, path: string) => `https://raw.githubusercontent.com/${repo}/${MODEL_BRANCH}/${path}`;

/** The hosted viewer showing a manifest. */
function openIn3dUrl(manifestUrl: string): string {
  const url = new URL(HOSTED_VIEWER);
  url.searchParams.set('manifest', manifestUrl);
  return url.href;
}

/** Where one manifest's Model views load it from. */
export interface ResolvedModel {
  /** The manifest's URL as the page loads it: absolute for a public repo, a site path for a copy. */
  src: string;
  /** The hosted viewer with this manifest, for a public repo whose manifest is on main; absent otherwise. */
  openIn3d?: string;
  /** For a private repo: every file the build copies, by its path in the repo, the manifest first. */
  files?: string[];
}

/** Where a private Project's copy of a file in its repo is served. */
const copiedModelPath = (projectId: string, file: string) => `/projects/${projectId}/models/${file}`;

/** The resolved model a `model:` field names; undefined for none, or one that didn't resolve. */
export function modelFor(project: Pick<Project, 'models'>, manifest: string | undefined): ResolvedModel | undefined {
  return manifest === undefined ? undefined : project.models[manifest];
}

export interface ResolvedModels {
  /** By manifest path: two images naming one manifest share it. */
  models: Record<string, ResolvedModel>;
  errors: Finding[];
  warnings: Finding[];
}

/**
 * The most Model views one page has without a warning (too-many-model-views),
 * counting every `model:` field, even two naming one manifest: each is a live
 * viewer of its own.
 */
const MAX_MODEL_VIEWS = 8;

/**
 * Where each Model view the Project's page names loads its model from, and
 * any problems with it. Warnings, never errors, for a public repo's model,
 * since a push to that repo mustn't fail this site's build:
 * model-not-on-main (the page shows the poster alone) and
 * too-many-model-views.
 */
export async function resolveModels(project: Project, github: GitHubSource): Promise<ResolvedModels> {
  const result: ResolvedModels = { models: {}, errors: [], warnings: [] };
  if (!project.page) return result;
  const named = pageModels(project.page);
  if (named.length > MAX_MODEL_VIEWS) {
    result.warnings.push({
      rule: 'too-many-model-views',
      message: `${stubFile(project.id)}: /projects/${project.id}/ has ${named.length} Model views (Surfaces and Custom sections together); more than ${MAX_MODEL_VIEWS} may be slow for the Visitor`,
    });
  }
  const seen = new Set<string>();
  for (const { field, path: manifest } of named) {
    if (seen.has(manifest)) continue;
    seen.add(manifest);
    if (!project.private) {
      const src = rawUrl(project.repo, manifest);
      if ((await github.readFile(project.repo, manifest, { ref: MODEL_BRANCH })) !== null) {
        result.models[manifest] = { src, openIn3d: openIn3dUrl(src) };
      } else {
        // No link to the hosted viewer while it would show nothing; the view
        // stays, and keeps its poster when the model doesn't load.
        result.models[manifest] = { src };
        result.warnings.push({
          rule: 'model-not-on-main',
          message: `${stubFile(project.id)}: ${field}: ${manifest} isn’t on ${project.repo}’s ${MODEL_BRANCH} branch; the page shows its screenshot alone until it is`,
        });
      }
      continue;
    }
    const copy = await filesToCopy(project.repo, manifest, github);
    if ('problem' in copy) {
      result.errors.push({ rule: 'unreadable-model', message: `${stubFile(project.id)}: ${field}: ${copy.problem}; the build copies a private repo's model into the site` });
      continue;
    }
    result.models[manifest] = { src: copiedModelPath(project.id, manifest), files: copy.files };
  }
  return result;
}

/** In a .scad file, the files it includes, uses or imports by a quoted name, as 3D Mockup Viewer finds them. */
const SCAD_REFERENCE = /\b(?:include|use)\s*<([^>]+)>|\bimport\s*\(\s*(?:file\s*=\s*)?"([^"]+)"/g;

/**
 * A file named relative to another file in the repo, as its path in the repo;
 * null for a URL, an absolute path or one outside the repo.
 */
function inRepo(from: string, name: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(name) || /^[/\\]/.test(name)) return null;
  const file = path.posix.normalize(path.posix.join(path.posix.dirname(from), name));
  return file === '..' || file.startsWith('../') ? null : file;
}

/**
 * Every file the viewer reads to show a manifest, as 3D Mockup Viewer reads
 * them: for each part not `omit`ted, its `file` (`<id>.stl` by default, and
 * not needed when the part has `scad`), and its `scad.file` with whatever
 * that includes, uses or imports, each relative to the file naming it.
 * Or what's wrong, naming the file in the repo (never its URL).
 */
async function filesToCopy(repo: string, manifest: string, github: GitHubSource): Promise<{ files: string[] } | { problem: string }> {
  const unreadable = (file: string, namedBy?: string) =>
    ({ problem: `${file}${namedBy ? `, named by ${namedBy},` : ''} can't be read from ${repo}'s ${MODEL_BRANCH} branch` });
  const notInRepo = (name: string, namedBy: string) => ({ problem: `${namedBy} names ${name}, which isn't a file in the repo` });

  const text = await github.readFile(repo, manifest, { ref: MODEL_BRANCH });
  if (text === null) return unreadable(manifest);
  let parts: unknown;
  try {
    parts = (JSON.parse(text) as { parts?: unknown }).parts;
  } catch {
    return { problem: `${manifest} isn't JSON` };
  }
  if (!Array.isArray(parts)) return { problem: `${manifest} isn't a 3D Mockup Viewer manifest: it has no "parts" list` };

  const files = [manifest];
  const add = (file: string) => files.includes(file) || files.push(file);
  const scadQueue: string[] = [];
  for (const part of parts as { id?: unknown; file?: unknown; scad?: { file?: unknown }; omit?: unknown }[]) {
    if (!part || typeof part !== 'object' || part.omit === true) continue;
    const scad = typeof part.scad?.file === 'string' ? part.scad.file : undefined;
    const name = typeof part.file === 'string' ? part.file : `${typeof part.id === 'string' ? part.id : 'part'}.stl`;
    const file = inRepo(manifest, name);
    if (!file) return notInRepo(name, manifest);
    if (await github.readFileBytes(repo, file, { ref: MODEL_BRANCH })) add(file);
    else if (!scad) return unreadable(file, manifest);
    if (scad) {
      const source = inRepo(manifest, scad);
      if (!source) return notInRepo(scad, manifest);
      scadQueue.push(source);
    }
  }

  const namedBy = new Map<string, string>(scadQueue.map((f) => [f, manifest]));
  for (let i = 0; i < scadQueue.length; i++) {
    const file = scadQueue[i];
    if (files.includes(file)) continue;
    const bytes = await github.readFileBytes(repo, file, { ref: MODEL_BRANCH });
    if (!bytes) return unreadable(file, namedBy.get(file));
    add(file);
    if (!/\.scad$/i.test(file)) continue;
    for (const m of new TextDecoder().decode(bytes).matchAll(SCAD_REFERENCE)) {
      const name = m[1] ?? m[2];
      const next = inRepo(file, name);
      if (!next) return notInRepo(name, file);
      if (!namedBy.has(next)) namedBy.set(next, file);
      if (!scadQueue.includes(next)) scadQueue.push(next);
    }
  }
  return { files };
}

// What the sketch and wordmark helpers share to run the build's rules on an
// SVG from wherever they're run.
import path from 'node:path';
import { repoRoot } from '../../../../src/config.ts';
import type { RepoPrivacy } from '../../../../src/projects/model.ts';

/**
 * Runs the rest of the helper from the repo root, as the build runs, so the
 * colour rules find the site's colour variables (src/projects/svg.ts reads
 * them from the working directory). Returns the paths given, resolved from
 * where the helper was run.
 */
export function atRepoRoot(files: string[]): string[] {
  const resolved = files.map((file) => path.resolve(file));
  process.chdir(repoRoot);
  return resolved;
}

/** The Project as the rules see it, from --private-repo: private, in that repo, or public. */
export const repoPrivacy = (privateRepo: string | undefined): RepoPrivacy =>
  privateRepo ? { private: true, repo: privateRepo } : { private: false, repo: '' };

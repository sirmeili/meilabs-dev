// The Course files under the content root (courses/<slug>.md), read directly
// for the build rules, which run before any page loads the collection.
import { readdir } from 'node:fs/promises';
import path from 'node:path';

/** A Course's slug from its filename, or null if it isn't a Course file. */
export function courseSlug(filename: string): string | null {
  return /^(.+)\.md$/.exec(filename)?.[1] ?? null;
}

/** The slugs of every Course in the content root. */
export async function courseSlugs(contentRoot: string): Promise<Set<string>> {
  const names = await readdir(path.join(contentRoot, 'courses')).catch(() => [] as string[]);
  return new Set(names.flatMap((n) => courseSlug(n) ?? []));
}

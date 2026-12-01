// Build rules for the Learning Section: everything wrong with a Track (its
// MISSION.md, areas.yaml and Learning records; see src/learning/files.ts),
// and Courses listing a Track that doesn't exist.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { readFrontmatter, readLearning } from '../learning/files.ts';
import type { BuildRule, Finding } from './index.ts';

/** `tracks:` on each Course file, read straight from courses/*.md. */
async function courseTracks(contentRoot: string): Promise<{ file: string; tracks: unknown[] }[]> {
  const dir = path.join(contentRoot, 'courses');
  const names = await readdir(dir).catch(() => [] as string[]);
  const found: { file: string; tracks: unknown[] }[] = [];
  for (const name of names.filter((n) => n.endsWith('.md')).sort()) {
    const { data } = readFrontmatter(await readFile(path.join(dir, name), 'utf8'));
    found.push({ file: `courses/${name}`, tracks: Array.isArray(data.tracks) ? data.tracks : [] });
  }
  return found;
}

export const learningRules: BuildRule = async ({ contentRoot }) => {
  const { tracks, findings } = await readLearning(contentRoot);
  const errors: Finding[] = [...findings];
  const slugs = new Set(tracks.map((t) => t.slug));
  for (const { file, tracks: listed } of await courseTracks(contentRoot)) {
    for (const track of listed) {
      if (typeof track !== 'string' || !slugs.has(track)) {
        errors.push({ rule: 'broken-ref', message: `${file} lists Track "${String(track)}", which doesn't exist` });
      }
    }
  }
  return { errors };
};

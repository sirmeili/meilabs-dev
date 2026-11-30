// What the Learning pages read: the Tracks (from the Track loader, ./files.ts)
// and the rendered Markdown of MISSION.md and the Learning records (from the
// `missions` and `learningRecords` content collections).
import { getCollection } from 'astro:content';
import { readBuildConfig } from '../config.ts';
import type { EntryRecord } from '../entries/collection.ts';
import { parseAboutRef } from '../entries/model.ts';
import { readLearning } from './files.ts';
import type { Track } from './model.ts';

export async function getTracks(): Promise<Track[]> {
  return (await readLearning(readBuildConfig().contentRoot)).tracks;
}

/** Rendered HTML without its first H1 (the page shows the title itself). */
const withoutTitle = (html: string | undefined) => (html ?? '').replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');

/** Each Track's rendered MISSION.md, by Track slug. */
export async function missionHtml(): Promise<Map<string, string>> {
  return new Map((await getCollection('missions')).map((m) => [m.id, withoutTitle(m.rendered?.html)]));
}

/** Each Track's rendered RESOURCES.md, by Track slug. */
export async function resourcesHtml(): Promise<Map<string, string>> {
  return new Map((await getCollection('resources')).map((r) => [r.id, withoutTitle(r.rendered?.html)]));
}

/** Each Learning record's rendered body, by "<track>/<NNNN-slug>". */
export async function recordHtml(): Promise<Map<string, string>> {
  return new Map((await getCollection('learningRecords')).map((r) => [r.id, withoutTitle(r.rendered?.html)]));
}

/** The Entries about a Track, or any of its Areas. */
export function entriesInTrack(entries: readonly EntryRecord[], track: string): EntryRecord[] {
  return entries.filter((e) =>
    e.data.about.some((raw) => {
      const ref = parseAboutRef(raw);
      return (ref?.type === 'track' && ref.id === track) || (ref?.type === 'area' && ref.id.startsWith(`${track}/`));
    }),
  );
}

/** The Entries about one Area. */
export function entriesInArea(entries: readonly EntryRecord[], track: string, area: string): EntryRecord[] {
  return entries.filter((e) =>
    e.data.about.some((raw) => {
      const ref = parseAboutRef(raw);
      return ref?.type === 'area' && ref.id === `${track}/${area}`;
    }),
  );
}

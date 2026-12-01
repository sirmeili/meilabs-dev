// The names refs resolve to: what an `about:` link or a Source in "Based on"
// reads as. One loader per ref type (REF_TYPES in ./model.ts), each giving
// [id, title] pairs; the result is keyed by `refKey(type, id)`.
import { getCourses } from '../courses/collection.ts';
import { getTracks } from '../learning/collection.ts';
import { getSkills } from '../skills/collection.ts';
import { getCatalog } from '../projects/catalog.ts';
import { refKey, type RefTitles, type RefType } from './model.ts';

const TITLES: Record<RefType, () => Promise<[string, string][]>> = {
  project: async () => (await getCatalog()).projects.map((p) => [p.id, p.name]),
  prototype: async () => (await getCatalog()).prototypes.map((p) => [p.id, p.name]),
  track: async () => (await getTracks()).map((t) => [t.slug, t.title]),
  area: async () => (await getTracks()).flatMap((t) => t.areas.map((a): [string, string] => [`${t.slug}/${a.slug}`, a.title])),
  record: async () => (await getTracks()).flatMap((t) => t.records.map((r): [string, string] => [`${t.slug}/${r.id}`, r.title])),
  course: async () => (await getCourses()).map((c) => [c.id, c.data.title]),
  skill: async () => (await getSkills()).map((s) => [s.id, s.data.name]),
};

export async function refTitles(): Promise<RefTitles> {
  const titles = new Map<string, string>();
  for (const [type, load] of Object.entries(TITLES) as [RefType, () => Promise<[string, string][]>][]) {
    for (const [id, title] of await load()) titles.set(refKey(type, id), title);
  }
  return titles;
}

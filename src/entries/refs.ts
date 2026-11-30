// The names refs resolve to: what an `about:` link or a Source in "Based on"
// reads as. Each item type adds its titles here, keyed by `refKey(type, id)`.
import { getCourses } from '../courses/collection.ts';
import { getSkills } from '../skills/collection.ts';
import { getCatalog } from '../projects/catalog.ts';
import { refKey, type RefTitles } from './model.ts';

export async function refTitles(): Promise<RefTitles> {
  const titles = new Map<string, string>();
  for (const course of await getCourses()) titles.set(refKey('course', course.id), course.data.title);
  for (const skill of await getSkills()) titles.set(refKey('skill', skill.id), skill.data.name);
  const { projects, prototypes } = await getCatalog();
  for (const item of [...projects, ...prototypes]) titles.set(refKey(item.kind, item.id), item.name);
  return titles;
}

// The names refs resolve to: what an `about:` link or a Source in "Based on"
// reads as. Each item type adds its titles here, keyed by `refKey(type, id)`.
import { getCourses } from '../courses/collection.ts';
import { refKey, type RefTitles } from './model.ts';

export async function refTitles(): Promise<RefTitles> {
  const titles = new Map<string, string>();
  for (const course of await getCourses()) titles.set(refKey('course', course.id), course.data.title);
  return titles;
}

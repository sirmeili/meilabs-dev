// The Courses, read from the content collection, in list order.
import { getCollection, type CollectionEntry } from 'astro:content';
import { sortCourses } from './model.ts';

export type CourseRecord = CollectionEntry<'courses'>;

export const COURSES_HREF = '/courses/';

export const courseHref = (slug: string) => `${COURSES_HREF}${slug}/`;

export async function getCourses(): Promise<CourseRecord[]> {
  return sortCourses(await getCollection('courses'));
}

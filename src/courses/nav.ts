// Courses in the site menu: a "Courses" item (under Learning) with each Course under it.
import type { NavItem } from '../nav/types.ts';
import { COURSES_HREF, courseHref, getCourses } from './collection.ts';

export async function coursesMenuItem(): Promise<NavItem> {
  const children = (await getCourses()).map((c) => ({ title: c.data.title, href: courseHref(c.id), status: c.data.status }));
  return { title: 'Courses', href: COURSES_HREF, ...(children.length ? { children } : {}) };
}

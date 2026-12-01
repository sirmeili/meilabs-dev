// Courses as plain data, and the views derived from them. No I/O here: pages
// get Courses from ./collection.ts and pass them in.

export const COURSES_HREF = '/courses/';

/** A Course's page. */
export const courseHref = (slug: string) => `${COURSES_HREF}${slug}/`;

export const COURSE_KINDS = ['course', 'book', 'video-series', 'other'] as const;
export type CourseKind = (typeof COURSE_KINDS)[number];

export const COURSE_STATUSES = ['planned', 'in-progress', 'finished', 'abandoned'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

/** How a kind or status reads on the site: "video series", "in progress". */
export function courseLabel(value: CourseKind | CourseStatus): string {
  return value.replace(/-/g, ' ');
}

/** The Course page's lead: "A book by The Rust project." */
export function courseSummary(course: { kind: CourseKind; provider: string }): string {
  if (course.kind === 'other') return `From ${course.provider}.`;
  return `A ${courseLabel(course.kind)} by ${course.provider}.`;
}

/** The stamp a status carries in lists, if it's a failure. */
export function courseFailureStamp(status: CourseStatus): string | undefined {
  return status === 'abandoned' ? 'Abandoned' : undefined;
}

/** Courses in list order: started newest first, then the ones not started (by title). */
export function sortCourses<T extends { id: string; data: { title: string; started?: Date } }>(courses: readonly T[]): T[] {
  return [...courses].sort((a, b) => {
    const as = a.data.started?.getTime();
    const bs = b.data.started?.getTime();
    if (as !== bs) {
      if (as === undefined) return 1;
      if (bs === undefined) return -1;
      return bs - as;
    }
    return a.data.title.localeCompare(b.data.title) || a.id.localeCompare(b.id);
  });
}

/** Whether an Entry is on this Course: its raw `about:` names it, or it cites it as a `course:` Source. */
export function isOnCourse(entry: { about: readonly unknown[]; sources: readonly unknown[] }, slug: string): boolean {
  const names = (ref: unknown) => !!ref && typeof ref === 'object' && (ref as Record<string, unknown>).course === slug;
  return entry.about.some(names) || entry.sources.some(names);
}

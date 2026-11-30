// Breadcrumb trails. Every trail starts at "meilabs" (home); the last step
// is the current page.
import type { Crumb, Section } from './types.ts';

export const HOME_CRUMB: Crumb = { title: 'meilabs', href: '/' };

/** The full trail for a page: home, then the given steps. */
export function trail(steps: readonly Crumb[]): Crumb[] {
  return [HOME_CRUMB, ...steps];
}

/** Steps for a page inside a Section: the Section, then the rest (e.g. a Track, then an Area). */
export function sectionCrumbs(section: Section, ...rest: Crumb[]): Crumb[] {
  return [{ title: section.title, href: section.href }, ...rest];
}

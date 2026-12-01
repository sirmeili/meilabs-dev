// The Learning Section. The drawer lists the Tracks; the site menu lists the
// Tracks with their Areas, then Courses.
import type { NavItem, Section } from '../nav/types.ts';
import { coursesMenuItem } from '../courses/nav.ts';
import { getTracks } from '../learning/collection.ts';
import { areaHref, trackHref } from '../learning/model.ts';

async function trackItems(withAreas: boolean): Promise<NavItem[]> {
  return (await getTracks()).map((track) => {
    const children = withAreas ? track.areas.map((a) => ({ title: a.title, href: areaHref(track.slug, a.slug) })) : [];
    return { title: track.title, href: trackHref(track.slug), ...(children.length ? { children } : {}) };
  });
}

export const learning: Section = {
  key: 'learning',
  title: 'Learning',
  href: '/learning/',
  summary: 'One Track per topic I’m learning, plus the Courses I’m working through.',
  bay: {
    tag: 'BAY // TRACKS',
    desc: 'What I’m learning, one Track per topic, and what I’ve learned so far.',
    footer: (items) => `${items.length} TRACKS`,
  },
  items: () => trackItems(false),
  menuItems: async () => [...(await trackItems(true)), await coursesMenuItem()],
};

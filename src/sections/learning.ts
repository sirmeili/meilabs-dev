// The Learning Section. Ticket #29 fills `items` with the Tracks and
// `menuItems` with the Tracks and their Areas; ticket #28 adds Courses to
// `menuItems`.
import type { Section } from '../nav/types.ts';
import { coursesMenuItem } from '../courses/nav.ts';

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
  menuItems: async () => [await coursesMenuItem()],
};

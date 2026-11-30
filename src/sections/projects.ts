// The Projects Section. Ticket #31 fills `items` from the Project stubs.
import type { Section } from '../nav/types.ts';

export const projects: Section = {
  key: 'projects',
  title: 'Projects',
  href: '/projects/',
  summary: 'Things I build to be used. The usable ones get their own subdomain.',
  bay: {
    tag: 'BAY // BUILDS',
    desc: 'Things I build to be used. The usable ones get their own subdomain, like',
    pill: 'project.meilabs.dev',
    footer: (items) => `${items.length} PROJECTS`,
  },
};

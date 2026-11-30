// The Projects Section: its items are the Project stubs, newest first.
import type { Section } from '../nav/types.ts';
import { getCatalog } from '../projects/catalog.ts';
import { itemHref, itemStatus } from '../projects/model.ts';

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
  items: async () =>
    (await getCatalog()).projects.map((item) => ({ title: item.name, href: itemHref(item), status: itemStatus(item) })),
};

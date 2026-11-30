// The Prototypes Section: its items are the Prototype stubs, newest first.
import type { Section } from '../nav/types.ts';
import { getCatalog } from '../projects/catalog.ts';
import { itemHref, itemStatus } from '../projects/model.ts';

export const prototypes: Section = {
  key: 'prototypes',
  title: 'Prototypes',
  href: '/prototypes/',
  summary: 'Quick builds that test one idea, each with a verdict.',
  bay: {
    tag: 'BAY // SANDBOX',
    desc: 'Quick builds to check whether an idea holds up. Each one ends with a verdict.',
    footer: (items) => `${items.length} PROTOTYPES`,
  },
  items: async () =>
    (await getCatalog()).prototypes.map((item) => ({ title: item.name, href: itemHref(item), status: itemStatus(item) })),
};

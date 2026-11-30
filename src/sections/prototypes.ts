// The Prototypes Section. Ticket #31 fills `items` from the Prototype stubs.
import type { Section } from '../nav/types.ts';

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
};

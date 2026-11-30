// The Skills Section. Ticket #33 fills `items` with the Installable Skills;
// ticket #35 adds Repo skills.
import type { Section } from '../nav/types.ts';

export const skills: Section = {
  key: 'skills',
  title: 'Skills',
  href: '/skills/',
  summary: 'Workflows I’ve packaged for agents.',
  bay: {
    tag: 'BAY // WORKFLOWS',
    desc: 'The workflows I’ve packaged for agents, grounded in work I actually did.',
    footer: (items) => `${items.length} SKILLS`,
  },
};

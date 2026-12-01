// The Skills Section: every Skill, Installable (from meiskills) or Repo skill
// (#35). The drawer and the site menu list them by name.
import type { Section } from '../nav/types.ts';
import { getSkills } from '../skills/collection.ts';
import { skillHref } from '../skills/model.ts';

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
  items: async () => (await getSkills()).map((s) => ({ title: s.data.name, href: skillHref(s.id) })),
};

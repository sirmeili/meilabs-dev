// Whatever's next: the last bay, backed by Suggestions. Ticket #36 fills
// `items` with the newest few Next up Suggestions.
import type { Section } from '../nav/types.ts';

export const whateversNext: Section = {
  key: 'suggestions',
  title: 'Whatever’s next',
  href: '/suggestions/',
  summary: 'What I plan to try next, from Visitors and my Advisor.',
  bay: {
    tag: 'BAY // OPEN SLOT',
    desc: 'It started with AI agents. It probably won’t stay there. Suggest something.',
    footer: (items) => `NEXT UP: ${items.length}`,
  },
};

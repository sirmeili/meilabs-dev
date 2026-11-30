// Whatever's next: the last bay, backed by Suggestions. Its drawer lists the
// newest few Next up Suggestions; its card counts all of them.
import type { Section } from '../nav/types.ts';
import { NEWEST_FEW, nextUp, suggestionAnchor } from '../suggestions/collection.ts';

// Set by `items` (loadBays calls it before `footer`), so the card can count
// every Next up Suggestion while the drawer shows only the newest few.
let nextUpCount: number | undefined;

export const whateversNext: Section = {
  key: 'suggestions',
  title: 'Whatever’s next',
  href: '/suggestions/',
  summary: 'What I plan to try next, from Visitors and my Advisor.',
  bay: {
    tag: 'BAY // OPEN SLOT',
    desc: 'It started with AI agents. It probably won’t stay there. Suggest something.',
    footer: (items) => `NEXT UP: ${nextUpCount ?? items.length}`,
  },
  // The site menu links only the page, not single Suggestions.
  menuItems: async () => [],
  items: async () => {
    const all = await nextUp();
    nextUpCount = all.length;
    return all.slice(0, NEWEST_FEW).map((s) => ({ title: s.title, href: `/suggestions/#${suggestionAnchor(s.number)}` }));
  },
};

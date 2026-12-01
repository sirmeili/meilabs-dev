// The site menu tree: Home, Entries, each Section with its items (Whatever's
// next is the last Section). Built from the Section registry, so adding a
// Section or an item needs no change to the menu component.
import type { NavItem, Section } from './types.ts';

export async function siteMenu(sections: readonly Section[]): Promise<NavItem[]> {
  const sectionEntries = await Promise.all(sections.map(async (section) => {
    const hook = section.menuItems ?? section.items;
    const children = hook ? await hook() : [];
    return { title: section.title, href: section.href, ...(children.length ? { children } : {}) };
  }));
  return [
    { title: 'Home', href: '/' },
    { title: 'Entries', href: '/entries/' },
    ...sectionEntries,
  ];
}

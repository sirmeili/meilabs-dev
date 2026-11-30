// Loads every bay's items once, for the bay cards and the spec drawer.
import { drawerSpec, type DrawerSpec } from './drawer.ts';
import type { NavItem, Section } from './types.ts';

export interface LoadedBay {
  section: Section;
  /** "01", "02", … */
  number: string;
  footer: string;
  items: NavItem[];
  spec: DrawerSpec;
}

export async function loadBays(sections: readonly Section[]): Promise<LoadedBay[]> {
  return Promise.all(sections.map(async (section, i) => {
    const items = section.items ? await section.items() : [];
    const { footer } = section.bay;
    return {
      section,
      number: String(i + 1).padStart(2, '0'),
      footer: typeof footer === 'function' ? footer(items) : footer,
      items,
      spec: drawerSpec(section, i + 1, items),
    };
  }));
}

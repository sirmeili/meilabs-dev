// The Section registry. The bays, the spec drawer and the site menu are all
// built from `bays`. Add a new Section to `sections`; Whatever's next is
// always appended last.
import type { Section } from '../nav/types.ts';
import { learning } from './learning.ts';
import { projects } from './projects.ts';
import { prototypes } from './prototypes.ts';
import { skills } from './skills.ts';
import { whateversNext } from './whatevers-next.ts';

const sections: Section[] = [projects, prototypes, learning, skills];

/** The bays, in order: every Section, then Whatever's next. */
export const bays: readonly Section[] = [...sections, whateversNext];

export function sectionByKey(key: string): Section {
  const section = bays.find((s) => s.key === key);
  if (!section) throw new Error(`no Section "${key}"`);
  return section;
}

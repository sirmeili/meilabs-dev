// What the spec drawer shows for a bay: the Section's summary, its items with
// their status, and a button to the Section page.
import type { NavItem, Section } from './types.ts';

export interface DrawerSpec {
  key: string;
  /** e.g. "SPEC SHEET // 03" */
  index: string;
  title: string;
  summary: string;
  items: NavItem[];
  go: { label: string; href: string };
}

/** `position` is the bay's 1-based number. */
export function drawerSpec(section: Section, position: number, items: NavItem[]): DrawerSpec {
  return {
    key: section.key,
    index: `SPEC SHEET // ${String(position).padStart(2, '0')}`,
    title: section.title,
    summary: section.summary,
    items,
    go: { label: `Open ${section.title} page →`, href: section.href },
  };
}

const TONES: Record<string, 'ok' | 'warn' | 'fail'> = {
  active: 'ok', confirmed: 'ok', finished: 'ok', shipped: 'ok', milestone: 'ok',
  inconclusive: 'warn', running: 'warn', open: 'warn', 'in progress': 'warn', 'in-progress': 'warn', planned: 'warn', 'next up': 'warn', exploring: 'warn',
  abandoned: 'fail', refuted: 'fail', 'dead end': 'fail', 'dead-end': 'fail',
};

/** The colour of a status tag: ok (green), warn (amber), fail (red), or none. */
export function statusTone(status: string): 'ok' | 'warn' | 'fail' | undefined {
  return TONES[status.toLowerCase()];
}

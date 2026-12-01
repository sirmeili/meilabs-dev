// The window a run looks in. By default it starts at the newest `date` among
// Entries with at least one non-url Source, so a Source-less note doesn't move
// it, and ends on the run date. --since overrides the start.
import type { EntrySources } from './entries.ts';
import type { Window } from './types.ts';

export function chooseWindow(entries: EntrySources[], today: string, since?: string): Window {
  if (since) return { start: since, end: today, startChosenBy: 'since' };
  const dates = entries
    .filter((e) => e.sources.some((s) => s.kind !== 'url'))
    .flatMap((e) => (e.date ? [e.date] : []))
    .sort();
  const newest = dates.at(-1);
  return newest
    ? { start: newest, end: today, startChosenBy: 'newest-entry-with-evidence' }
    : { start: null, end: today, startChosenBy: 'no-entry-with-evidence' };
}

export function inWindow(date: string, window: Window): boolean {
  return (window.start === null || date >= window.start) && date <= window.end;
}

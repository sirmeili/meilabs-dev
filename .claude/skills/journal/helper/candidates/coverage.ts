// Coverage: a Source is covered when an Entry cites it in `sources:`, whatever
// its `draft` value, or when a draft in an open /journal PR cites it.
//
// A Course status change is the exception: its Source (`course: <slug>`) is
// the Course itself, which an Entry may have cited before the change. Only an
// Entry dated on or after the change covers it.
import { parseSource, type Source } from '../../../../../src/entries/model.ts';
import type { EntrySources } from './entries.ts';
import type { Candidate } from './types.ts';

/** A Source's identity: repos compare without case; commits compare by sha prefix (see `covers`). */
function key(source: Source): string {
  switch (source.kind) {
    case 'commit':
      return `commit:${source.repo.toLowerCase()}`;
    case 'issue':
      return `issue:${source.repo.toLowerCase()}#${source.number}`;
    case 'url':
      return `url:${source.url}`;
    default:
      return `${source.kind}:${source.id}`;
  }
}

/** Builds a test for "is this candidate covered?" from every Entry's Sources. */
export function coverage(entries: EntrySources[]): (candidate: Candidate) => boolean {
  /** Per key, the dates of the Entries citing it (null when an Entry's date is broken). */
  const keys = new Map<string, (string | null)[]>();
  /** Cited commit shas per repo key; an Entry may cite a short sha. */
  const shas = new Map<string, string[]>();
  for (const { date, sources } of entries) {
    for (const source of sources) {
      if (source.kind === 'commit') {
        const list = shas.get(key(source)) ?? [];
        list.push(source.sha.toLowerCase());
        shas.set(key(source), list);
      } else {
        keys.set(key(source), [...(keys.get(key(source)) ?? []), date]);
      }
    }
  }
  return (candidate) => {
    const source = parseSource(candidate.source);
    if (!source) return false;
    if (source.kind !== 'commit') {
      const dates = keys.get(key(source)) ?? [];
      if (!candidate.signals.includes('course-status-change')) return dates.length > 0;
      // A Course status change is covered only by an Entry dated on or after
      // the change: one citing the Course before then was about an earlier
      // stage. An Entry with a broken date covers no change.
      return dates.some((d) => d !== null && d >= candidate.date);
    }
    const sha = source.sha.toLowerCase();
    return (shas.get(key(source)) ?? []).some((c) => sha.startsWith(c) || c.startsWith(sha));
  };
}

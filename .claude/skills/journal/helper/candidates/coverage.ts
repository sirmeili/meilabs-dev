// Coverage: a Source is covered when an Entry cites it in `sources:`, whatever
// its `draft` value, or when a draft in an open /journal PR cites it.
import { parseSource, type Source } from '../../../../../src/entries/model.ts';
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

/** Builds a test for "is this candidate covered?" from every cited Source. */
export function coverage(cited: Source[]): (candidate: Candidate) => boolean {
  const keys = new Set<string>();
  /** Cited commit shas per repo key; an Entry may cite a short sha. */
  const shas = new Map<string, string[]>();
  for (const source of cited) {
    if (source.kind === 'commit') {
      const list = shas.get(key(source)) ?? [];
      list.push(source.sha.toLowerCase());
      shas.set(key(source), list);
    } else {
      keys.add(key(source));
    }
  }
  return (candidate) => {
    const source = parseSource(candidate.source);
    if (!source) return false;
    if (source.kind !== 'commit') return keys.has(key(source));
    const sha = source.sha.toLowerCase();
    return (shas.get(key(source)) ?? []).some((c) => sha.startsWith(c) || c.startsWith(sha));
  };
}

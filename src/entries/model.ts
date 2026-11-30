// Entries as plain data, and the views derived from them. No I/O here: the
// pages get Entries from ./collection.ts and pass them in.
import { recordHref } from '../learning/model.ts';

export const ENTRY_KINDS = ['note', 'milestone', 'dead-end', 'decision'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** How a kind reads on the site. */
export function kindLabel(kind: EntryKind): string {
  return kind === 'dead-end' ? 'dead end' : kind;
}

/** "02 NOV 2026", the ledger date. Dates are calendar days, so read them in UTC. */
export function formatDay(date: Date): string {
  return date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .toUpperCase()
    // en-GB writes September as "Sept"; the ledger uses three letters throughout.
    .replace('SEPT', 'SEP');
}

/** The stamp a kind carries in lists, if it's a failure. */
export function failureStamp(kind: EntryKind): string | undefined {
  return kind === 'dead-end' ? 'Dead end' : undefined;
}

/** How many Entries the front page lists. */
export const RECENT_ENTRIES = 5;

/** The front page's Recent Entries, from a newest-first list. */
export function recentEntries<T>(newestFirst: readonly T[], count = RECENT_ENTRIES): T[] {
  return newestFirst.slice(0, count);
}

export interface MonthGroup<T> {
  /** "November 2026" */
  month: string;
  entries: T[];
}

/** The timeline: a newest-first list grouped by calendar month, keeping its order. */
export function byMonth<T extends { data: { date: Date } }>(newestFirst: readonly T[]): MonthGroup<T>[] {
  const groups: MonthGroup<T>[] = [];
  for (const entry of newestFirst) {
    const month = entry.data.date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const last = groups.at(-1);
    if (last?.month === month) last.entries.push(entry);
    else groups.push({ month, entries: [entry] });
  }
  return groups;
}

/**
 * The Entries either side of one in a newest-first list: `prev` is the next
 * older, `next` the next newer.
 */
export function prevNext<T>(newestFirst: readonly T[], index: number): { prev?: T; next?: T } {
  return { prev: newestFirst[index + 1], next: index > 0 ? newestFirst[index - 1] : undefined };
}

/** What an Entry can be about. */
export const ABOUT_TYPES = ['project', 'prototype', 'track', 'area', 'course'] as const;
export type AboutType = (typeof ABOUT_TYPES)[number];

export interface AboutRef {
  type: AboutType;
  id: string;
}

/** A `{<type>: <id>}` ref from `about:`, or null if it isn't one. */
export function parseAboutRef(raw: unknown): AboutRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const pairs = Object.entries(raw);
  if (pairs.length !== 1) return null;
  const [type, id] = pairs[0];
  if (!(ABOUT_TYPES as readonly string[]).includes(type) || typeof id !== 'string' || !id) return null;
  return { type: type as AboutType, id };
}

export interface AboutLink extends AboutRef {
  href: string;
  label: string;
}

/**
 * Where an `about:` ref links, and what it reads as: the item's name from
 * `titles`, else its id. Track refs (`agentic-engineering`) and Area
 * refs (`agentic-engineering/evals`) both live under /learning/; Project and
 * Prototype addresses are placeholders until their tickets give them pages.
 */
export function aboutLink(ref: AboutRef, titles?: RefTitles): AboutLink {
  const href = {
    project: `/projects/${ref.id}/`,
    prototype: `/prototypes/${ref.id}/`,
    track: `/learning/${ref.id}/`,
    area: `/learning/${ref.id}/`,
    course: `/courses/${ref.id}/`,
  }[ref.type];
  return { ...ref, href, label: titles?.get(refKey(ref.type, ref.id)) ?? ref.id };
}

/** An Entry's `about:` refs, as links. */
export function aboutLinks(about: readonly unknown[], titles?: RefTitles): AboutLink[] {
  return about.map(parseAboutRef).flatMap((ref) => (ref ? [aboutLink(ref, titles)] : []));
}

/**
 * The names of the items refs can point at, keyed by `refKey(type, id)`
 * (e.g. "course:evals-in-practice"). Loaded by ./refs.ts; a ref with no name
 * here reads as its id.
 */
export type RefTitles = ReadonlyMap<string, string>;

export const refKey = (type: string, id: string) => `${type}:${id}`;

export const SOURCE_MEDIA =['video', 'podcast', 'article', 'book', 'talk'] as const;
export type SourceMedium = (typeof SOURCE_MEDIA)[number];

/** What an Entry is based on, shown in its "Based on" footer. */
export type Source =
  | { kind: 'url'; url: string; title: string; medium?: SourceMedium }
  | { kind: 'commit'; repo: string; sha: string }
  | { kind: 'issue'; repo: string; number: number }
  | { kind: 'course'; slug: string }
  | { kind: 'skill'; id: string }
  /** A Learning record: `record: <track>/NNNN-<slug>`. */
  | { kind: 'record'; track: string; id: string; number: number };

/** Whether a Source may be shown: commits in a private repo are left out, so the repo doesn't leak. */
export function isShownSource(source: Source, privateRepos: ReadonlySet<string>): boolean {
  return !(source.kind === 'commit' && privateRepos.has(source.repo.toLowerCase()));
}

const REPO = '[\\w.-]+/[\\w.-]+';
const COMMIT_REF = new RegExp(`^(${REPO})@([0-9a-f]{7,40})$`);
const ISSUE_REF = new RegExp(`^(${REPO})#([1-9]\\d*)$`);
const RECORD_REF = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/((\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*)$/;

/**
 * A Source from `sources:`, or null if it's broken: an unknown kind, a
 * malformed commit or issue ref, or a url without a title.
 */
export function parseSource(raw: unknown): Source | null {
  if (!raw || typeof raw !== 'object') return null;
  const fields = raw as Record<string, unknown>;
  const keys = Object.keys(fields);
  if ('url' in fields) {
    const { url, title, medium } = fields;
    if (keys.some((k) => !['url', 'title', 'medium'].includes(k))) return null;
    if (typeof url !== 'string' || !/^https?:\/\//.test(url) || !URL.canParse(url)) return null;
    if (typeof title !== 'string' || !title.trim()) return null;
    if (medium !== undefined && !(SOURCE_MEDIA as readonly unknown[]).includes(medium)) return null;
    return { kind: 'url', url, title, ...(medium ? { medium: medium as SourceMedium } : {}) };
  }
  if (keys.length !== 1 || typeof fields[keys[0]] !== 'string') return null;
  const value = fields[keys[0]] as string;
  if (keys[0] === 'commit') {
    const m = COMMIT_REF.exec(value);
    return m ? { kind: 'commit', repo: m[1], sha: m[2] } : null;
  }
  if (keys[0] === 'issue') {
    const m = ISSUE_REF.exec(value);
    return m ? { kind: 'issue', repo: m[1], number: Number(m[2]) } : null;
  }
  if (keys[0] === 'record') {
    const m = RECORD_REF.exec(value);
    return m ? { kind: 'record', track: m[1], id: m[2], number: Number(m[3]) } : null;
  }
  if (keys[0] === 'course') {
    // Whether the Course exists is a build rule.
    return value ? { kind: 'course', slug: value } : null;
  }
  if (keys[0] === 'skill') {
    // Whether the Skill exists is a build rule (src/build-rules/entries.ts).
    return value.trim() ? { kind: 'skill', id: value.trim() } : null;
  }
  return null;
}

const VIDEO_HOSTS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com'];
const PODCAST_HOSTS = [
  'podcasts.apple.com',
  'overcast.fm',
  'pca.st',
  'pocketcasts.com',
  'castro.fm',
  'podcasts.google.com',
  'podcastaddict.com',
  'castbox.fm',
  'player.fm',
  'podbean.com',
  'buzzsprout.com',
  'simplecast.com',
  'transistor.fm',
  'libsyn.com',
  'anchor.fm',
  'podcasters.spotify.com',
];

const onHost = (host: string, hosts: string[]) => hosts.some((h) => host === h || host.endsWith(`.${h}`));

/** A url Source's medium: `medium:` if given, else guessed from the address (undefined when there's no telling). */
export function sourceMedium(source: Extract<Source, { kind: 'url' }>): SourceMedium | undefined {
  if (source.medium) return source.medium;
  const url = new URL(source.url);
  const host = url.hostname.toLowerCase();
  if (onHost(host, VIDEO_HOSTS)) return 'video';
  if (onHost(host, PODCAST_HOSTS)) return 'podcast';
  if (host === 'open.spotify.com' && /^\/(episode|show)\//.test(url.pathname)) return 'podcast';
  return undefined;
}

export type SourceIcon = 'play' | 'podcast' | 'link';

export interface SourceView {
  /** Small caps label before the link: "Video", "Podcast", "Commit"... */
  label: string;
  icon: SourceIcon;
  href: string;
  text: string;
}

/** How a Source shows in "Based on". */
export function viewSource(source: Source, titles?: RefTitles): SourceView {
  switch (source.kind) {
    case 'url': {
      const medium = sourceMedium(source);
      const icon: SourceIcon = medium === 'video' ? 'play' : medium === 'podcast' ? 'podcast' : 'link';
      const label = medium ? medium[0].toUpperCase() + medium.slice(1) : 'Link';
      return { label, icon, href: source.url, text: source.title };
    }
    case 'commit':
      return {
        label: 'Commit',
        icon: 'link',
        href: `https://github.com/${source.repo}/commit/${source.sha}`,
        text: `${source.repo}@${source.sha}`,
      };
    case 'issue':
      return {
        label: 'Issue',
        icon: 'link',
        href: `https://github.com/${source.repo}/issues/${source.number}`,
        text: `${source.repo}#${source.number}`,
      };
    case 'record':
      return {
        label: 'Learning record',
        icon: 'link',
        href: recordHref(source.track, source.number),
        text: titles?.get(refKey('record', `${source.track}/${source.id}`)) ?? `${source.track}/${source.id}`,
      };
    case 'course':
      return {
        label: 'Course',
        icon: 'link',
        href: `/courses/${source.slug}/`,
        text: titles?.get(refKey('course', source.slug)) ?? source.slug,
      };
    case 'skill':
      return { label: 'Skill', icon: 'link', href: `/skills/${source.id}/`, text: titles?.get(refKey('skill', source.id)) ?? source.id };
  }
}

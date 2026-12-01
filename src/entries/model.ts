// Entries as plain data, and the views derived from them. No I/O here: the
// pages get Entries from ./collection.ts and pass them in.
import { courseHref } from '../courses/model.ts';
import { areaHref, recordHref, trackHref } from '../learning/model.ts';
import { itemHref } from '../projects/model.ts';
import { skillHref } from '../skills/model.ts';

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

/**
 * The ref types: the items an `about:` ref or a Source can name, by type.
 * Each says how a ref's value parses into the item's id (null when it's
 * malformed), where the item's page is, and how a Source to it is labelled.
 * Whether an item exists (build rules, src/build-rules/entries.ts) and what
 * it's called (src/entries/refs.ts) need I/O, so they live in tables keyed by
 * the same types.
 */
export interface RefTypeInfo {
  parse(value: string): string | null;
  href(id: string): string;
  label: string;
}

const nonEmpty = (value: string) => value || null;
const RECORD_ID = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/((\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*)$/;

export const REF_TYPES = {
  project: { parse: nonEmpty, href: (id) => itemHref({ kind: 'project', id }), label: 'Project' },
  prototype: { parse: nonEmpty, href: (id) => itemHref({ kind: 'prototype', id }), label: 'Prototype' },
  /** `track: <slug>` */
  track: { parse: nonEmpty, href: trackHref, label: 'Track' },
  /** `area: <track>/<slug>` */
  area: { parse: nonEmpty, href: (id) => areaHref(...splitOnce(id)), label: 'Area' },
  course: { parse: nonEmpty, href: courseHref, label: 'Course' },
  skill: { parse: (value) => value.trim() || null, href: skillHref, label: 'Skill' },
  /** `record: <track>/NNNN-<slug>`. Records have no page of their own: a ref goes to its anchor on the Track page. */
  record: {
    parse: (value) => (RECORD_ID.test(value) ? value : null),
    href: (id) => {
      const [, track, , number] = RECORD_ID.exec(id) ?? [];
      return recordHref(track, Number(number));
    },
    label: 'Learning record',
  },
} as const satisfies Record<string, RefTypeInfo>;

export type RefType = keyof typeof REF_TYPES;

/** "agentic-engineering/evals" -> ["agentic-engineering", "evals"] */
function splitOnce(id: string): [string, string] {
  const i = id.indexOf('/');
  return [id.slice(0, i), id.slice(i + 1)];
}

/** A ref to one item: `{<type>: <id>}`. */
export interface Ref<T extends RefType = RefType> {
  type: T;
  id: string;
}

/** A `{<type>: <id>}` ref, if it's one of `types` and its id parses; else null. */
function parseRef<T extends RefType>(raw: unknown, types: readonly T[]): Ref<T> | null {
  if (!raw || typeof raw !== 'object') return null;
  const pairs = Object.entries(raw);
  if (pairs.length !== 1) return null;
  const [type, value] = pairs[0];
  if (!(types as readonly string[]).includes(type) || typeof value !== 'string') return null;
  const id = REF_TYPES[type as T].parse(value);
  return id ? { type: type as T, id } : null;
}

/** What an Entry can be about. */
export const ABOUT_TYPES = ['project', 'prototype', 'track', 'area', 'course'] as const satisfies readonly RefType[];
export type AboutType = (typeof ABOUT_TYPES)[number];

export type AboutRef = Ref<AboutType>;

/** A `{<type>: <id>}` ref from `about:`, or null if it isn't one. */
export function parseAboutRef(raw: unknown): AboutRef | null {
  return parseRef(raw, ABOUT_TYPES);
}

export interface RefLink<T extends RefType = RefType> extends Ref<T> {
  href: string;
  label: string;
}

export type AboutLink = RefLink<AboutType>;

/** Where a ref links, and what it reads as: the item's name from `titles`, else its id. */
export function refLink<T extends RefType>(ref: Ref<T>, titles?: RefTitles): RefLink<T> {
  return { ...ref, href: REF_TYPES[ref.type].href(ref.id), label: titles?.get(refKey(ref.type, ref.id)) ?? ref.id };
}

/** An Entry's `about:` refs, as links. */
export function aboutLinks(about: readonly unknown[], titles?: RefTitles): AboutLink[] {
  return about.map(parseAboutRef).flatMap((ref) => (ref ? [refLink(ref, titles)] : []));
}

/**
 * The names of the items refs can point at, keyed by `refKey(type, id)`
 * (e.g. "course:evals-in-practice"). Loaded by ./refs.ts; a ref with no name
 * here reads as its id.
 */
export type RefTitles = ReadonlyMap<string, string>;

export const refKey = (type: RefType, id: string) => `${type}:${id}`;

/** Entries with an `about:` ref that `matches` accepts, in the order given. */
export function entriesAboutMatching<T extends { data: { about: readonly unknown[] } }>(
  entries: readonly T[],
  matches: (ref: AboutRef) => boolean,
): T[] {
  return entries.filter((e) => e.data.about.some((raw) => {
    const ref = parseAboutRef(raw);
    return !!ref && matches(ref);
  }));
}

/** Entries with a Source that `matches` accepts, in the order given. */
export function entriesCitingMatching<T extends { data: { sources: readonly unknown[] } }>(
  entries: readonly T[],
  matches: (source: Source) => boolean,
): T[] {
  return entries.filter((e) => e.data.sources.some((raw) => {
    const source = parseSource(raw);
    return !!source && matches(source);
  }));
}

export const SOURCE_MEDIA =['video', 'podcast', 'article', 'book', 'talk'] as const;
export type SourceMedium = (typeof SOURCE_MEDIA)[number];

/** The ref types a Source can name (`course: <slug>`, `skill: <id>`, `record: <track>/NNNN-<slug>`). */
export const SOURCE_REF_TYPES = ['course', 'skill', 'record'] as const satisfies readonly RefType[];
export type SourceRefType = (typeof SOURCE_REF_TYPES)[number];

/** What an Entry is based on, shown in its "Based on" footer. */
export type Source =
  | { kind: 'url'; url: string; title: string; medium?: SourceMedium }
  | { kind: 'commit'; repo: string; sha: string }
  | { kind: 'issue'; repo: string; number: number }
  /** An item on this site; whether it exists is a build rule (src/build-rules/entries.ts). */
  | { kind: SourceRefType; id: string };

/** Whether a Source may be shown: commits in a private repo are left out, so the repo doesn't leak. */
export function isShownSource(source: Source, privateRepos: ReadonlySet<string>): boolean {
  return !(source.kind === 'commit' && privateRepos.has(source.repo.toLowerCase()));
}

const REPO = '[\\w.-]+/[\\w.-]+';
const COMMIT_REF = new RegExp(`^(${REPO})@([0-9a-f]{7,40})$`);
const ISSUE_REF = new RegExp(`^(${REPO})#([1-9]\\d*)$`);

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
  const ref = parseRef(raw, SOURCE_REF_TYPES);
  return ref ? { kind: ref.type, id: ref.id } : null;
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
    default: {
      const link = refLink({ type: source.kind, id: source.id }, titles);
      return { label: REF_TYPES[source.kind].label, icon: 'link', href: link.href, text: link.label };
    }
  }
}

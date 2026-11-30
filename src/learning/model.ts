// Tracks, Areas and Learning records as plain data, and the views derived
// from them. No I/O here: ./files.ts reads them from the teach workspaces.

export const AREA_STATUSES = ['exploring', 'working', 'parked'] as const;
export type AreaStatus = (typeof AREA_STATUSES)[number];

/** Area slugs that would clash with a Track's own folders (published under /learning/<track>/). */
export const RESERVED_AREA_SLUGS = ['lessons', 'reference', 'assets'] as const;

export interface Area {
  slug: string;
  title: string;
  summary: string;
  status: AreaStatus;
}

export interface LearningRecord {
  /** The Track's slug. */
  track: string;
  /** The filename without `.md`, e.g. "0007-evals-first": what a `record:` ref names after the Track. */
  id: string;
  /** From the filename: 7 for 0007-evals-first.md. */
  number: number;
  /** From the H1. */
  title: string;
  /** The Area's slug, if the record has one. */
  area?: string;
  /** The number of the record that replaced this one (`status: superseded by NNNN`). */
  supersededBy?: number;
  /** When it was first committed; undefined when git doesn't know the file. */
  date?: Date;
}

export interface Track {
  /** The folder name under learning/. */
  slug: string;
  /** From MISSION.md's H1, without "Mission: ". */
  title: string;
  /** The Mission line: the first paragraph under MISSION.md's "## Why". */
  missionLine: string;
  /** When the folder was first committed; undefined when git doesn't know it. */
  started?: Date;
  /** In areas.yaml order. */
  areas: Area[];
  /** In number order. */
  records: LearningRecord[];
  /** teach's `lessons/*.html`, in filename order. */
  lessons: Lesson[];
  /** teach's `reference/*.html`, in filename order. */
  reference: TutorPage[];
  /** From the optional LANDSCAPE.md frontmatter. Only build checks read it: never shown on the site. */
  landscape?: Landscape;
}

/**
 * A Track's Landscape: the field mapped into Regions (LANDSCAPE.md). A Region
 * becomes an Area, under the same slug, once the Owner starts learning it.
 */
export interface Landscape {
  /** When the Landscape was last curated (`curated:`); kept for later use, not shown in v1. */
  curated?: Date;
  /** The Region slugs (`regions:`), each with a `{#slug}` heading anchor in the body. */
  regions: string[];
  /** Groups of Region slugs that overlap (`overlaps:`). */
  overlaps: string[][];
}

/** The `{#slug}` anchors on a Markdown body's headings, e.g. "## Evals {#evals}". */
export function headingAnchors(body: string): Set<string> {
  return new Set([...body.matchAll(/^#{1,6}\s.*\{#([^}\s]+)\}\s*$/gm)].map((m) => m[1]));
}

/** An HTML page the AI tutor (teach) wrote, published unmodified. */
export interface TutorPage {
  /** The Track's slug. */
  track: string;
  /** The filename without `.html`, e.g. "0001-red-then-green". */
  id: string;
  /** From `<title>`, else the first `<h1>`, else the id. */
  title: string;
  /** Where it's published: /learning/<track>/<folder>/<file>. */
  href: string;
}

/** A Lesson: a tutor page in `lessons/`, in one Area or none (`<meta name="area">`). */
export interface Lesson extends TutorPage {
  area?: string;
}

/** The folders of a Track published as they are, under /learning/<track>/. NOTES.md is never among them. */
export const PUBLISHED_FOLDERS = ['lessons', 'reference', 'assets'] as const;
export type PublishedFolder = (typeof PUBLISHED_FOLDERS)[number];

export const tutorPageHref = (track: string, folder: PublishedFolder, file: string) => `/learning/${track}/${folder}/${file}`;

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** The attributes of each `<meta>` tag in an HTML document. */
function metaTags(html: string): Record<string, string>[] {
  return [...html.matchAll(/<meta\b([^>]*)>/gi)].map(([, attrs]) =>
    Object.fromEntries(
      [...attrs.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map(([, k, a, b, c]) => [
        k.toLowerCase(),
        decode(a ?? b ?? c ?? ''),
      ]),
    ),
  );
}

/** A tutor page's title and (for Lessons) Area, read from its HTML. */
export function parseTutorHtml(html: string): { title?: string; area?: string } {
  const strip = (s: string) => decode(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim() || undefined;
  const title = strip(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '') ?? strip(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? '');
  const area = metaTags(html).find((m) => m.name?.toLowerCase() === 'area')?.content?.trim() || undefined;
  return { title, area };
}

/** Title and Mission line from MISSION.md (teach's format: "# Mission: {Topic}", then "## Why"). */
export function parseMission(text: string): { title?: string; missionLine: string } {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const h1 = lines.find((l) => /^#\s+/.test(l));
  const title = h1?.replace(/^#\s+/, '').replace(/^Mission:\s*/i, '').trim() || undefined;
  const why = lines.findIndex((l) => /^##\s+Why\s*$/i.test(l));
  const paragraph: string[] = [];
  if (why >= 0) {
    for (const line of lines.slice(why + 1)) {
      if (/^#/.test(line)) break;
      if (!line.trim()) {
        if (paragraph.length) break;
        continue;
      }
      paragraph.push(line.trim());
    }
  }
  return { title, missionLine: paragraph.join(' ') };
}

/** "0007-evals-first.md" -> number 7, id "0007-evals-first"; null if it isn't NNNN-<slug>.md. */
export function parseRecordFilename(name: string): { number: number; id: string } | null {
  const m = /^(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.exec(name);
  return m ? { number: Number(m[1]), id: name.slice(0, -3) } : null;
}

/**
 * A record's `status:`. Missing or "active" is active; "superseded by NNNN"
 * (or teach's "superseded by LR-NNNN") names the record that replaced it.
 * Null when it's neither.
 */
export function parseRecordStatus(raw: unknown): { supersededBy?: number } | null {
  if (raw === undefined || raw === null || raw === 'active') return {};
  if (typeof raw !== 'string') return null;
  const m = /^superseded by (?:LR-)?(\d{1,4})$/i.exec(raw.trim());
  return m ? { supersededBy: Number(m[1]) } : null;
}

/** The first H1 of a Markdown body. */
export function markdownTitle(body: string): string | undefined {
  return /^#\s+(.+?)\s*#*\s*$/m.exec(body)?.[1];
}

export const trackHref = (track: string) => `/learning/${track}/`;
export const areaHref = (track: string, area: string) => `/learning/${track}/${area}/`;
/** The anchor a record has on its Track's and Area's pages, e.g. "lr-0007". */
export const recordAnchor = (number: number) => `lr-${String(number).padStart(4, '0')}`;
/** Records have no page of their own: a ref to one goes to its anchor on the Track page. */
export const recordHref = (track: string, number: number) => `${trackHref(track)}#${recordAnchor(number)}`;

/** Newest first by git date (undated ones last), then highest number first. */
export function newestFirst<T extends LearningRecord>(records: readonly T[]): T[] {
  return [...records].sort(
    (a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity) || b.number - a.number,
  );
}

/** The record that replaced this one, if it was superseded. */
export function replacement<T extends LearningRecord>(track: { records: readonly T[] }, record: LearningRecord): T | undefined {
  return record.supersededBy === undefined ? undefined : track.records.find((r) => r.number === record.supersededBy);
}

/** The Areas either side of one, in areas.yaml order. */
export function areaPrevNext(areas: readonly Area[], slug: string): { prev?: Area; next?: Area } {
  const i = areas.findIndex((a) => a.slug === slug);
  return { prev: i > 0 ? areas[i - 1] : undefined, next: i >= 0 ? areas[i + 1] : undefined };
}

/** "1 RECORD", "3 ENTRIES": a count for tiles. */
export function countLabel(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The refs Tracks and Areas answer to: `track: <slug>`, `area: <track>/<slug>`, `record: <track>/<NNNN-slug>`. */
export function learningRefs(tracks: readonly Track[]): { track: Set<string>; area: Set<string>; record: Set<string> } {
  return {
    track: new Set(tracks.map((t) => t.slug)),
    area: new Set(tracks.flatMap((t) => t.areas.map((a) => `${t.slug}/${a.slug}`))),
    record: new Set(tracks.flatMap((t) => t.records.map((r) => `${t.slug}/${r.id}`))),
  };
}

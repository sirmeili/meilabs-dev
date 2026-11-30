// The Track loader: reads every teach workspace under <contentRoot>/learning/
// into Tracks (with their Areas and Learning records), plus anything wrong
// with them as build-rule findings. Pages, the Learning Section's nav hooks
// and the build rules all read Tracks through `readLearning`, so they agree.
//
//   learning/<track>/MISSION.md                 title (H1) and Mission line (## Why)
//   learning/<track>/areas.yaml                 the Areas (optional: none = "Not started yet")
//   learning/<track>/learning-records/NNNN-<slug>.md   the Learning records
//   learning/<track>/lessons/*.html             the Lessons (Area from <meta name="area">)
//   learning/<track>/reference/*.html           the reference pages
//   learning/<track>/RESOURCES.md               the resources (rendered on the Track page)
//   learning/<track>/LANDSCAPE.md               the Landscape (optional; checked, never shown)
//   learning/<track>/NOTES.md                   never read, never published
//
// Dates come from git: a Track starts with the first commit touching its
// folder, a record dates from the first commit touching its file.
import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { parse as parseYaml } from 'yaml';
import {
  AREA_STATUSES,
  PUBLISHED_FOLDERS,
  headingAnchors,
  RESERVED_AREA_SLUGS,
  markdownTitle,
  parseMission,
  parseTutorHtml,
  tutorPageHref,
  parseRecordFilename,
  parseRecordStatus,
  type Area,
  type AreaStatus,
  type LearningRecord,
  type Landscape,
  type Lesson,
  type PublishedFolder,
  type Track,
  type TutorPage,
} from './model.ts';

/** A problem with a Track, as a build rule reports it. */
export interface LearningFinding {
  rule: string;
  message: string;
}

export interface Learning {
  /** Every Track, by slug. */
  tracks: Track[];
  findings: LearningFinding[];
}

const run = promisify(execFile);

/** Splits `---` frontmatter from a Markdown file. */
export function readFrontmatter(text: string): { data: Record<string, unknown>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data = parseYaml(m[1]) as unknown;
  return { data: data && typeof data === 'object' ? (data as Record<string, unknown>) : {}, body: text.slice(m[0].length) };
}

/**
 * When git first saw each file under `dir` (paths relative to it). Empty when
 * `dir` isn't in a git repo. Real builds need the full history checked out.
 */
async function firstCommitDates(dir: string): Promise<Map<string, Date>> {
  const dates = new Map<string, Date>();
  try {
    const { stdout } = await run('git', ['log', '--format=%x01%aI', '--name-only', '--relative', '--', '.'], {
      cwd: dir,
      maxBuffer: 64 * 1024 * 1024,
    });
    let date: Date | undefined;
    // Newest commit first, so the last date seen for a path is its first commit.
    for (const line of stdout.split('\n')) {
      if (line.startsWith('\x01')) date = new Date(line.slice(1));
      else if (line.trim() && date) dates.set(line.trim(), date);
    }
  } catch {
    // Not a git checkout: no dates.
  }
  return dates;
}

const oldest = (dates: Iterable<Date>) => [...dates].reduce<Date | undefined>((a, d) => (!a || d < a ? d : a), undefined);

async function readAreas(trackDir: string, file: string, findings: LearningFinding[]): Promise<Area[]> {
  const text = await readFile(path.join(trackDir, 'areas.yaml'), 'utf8').catch(() => undefined);
  if (text === undefined) return [];
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (e) {
    findings.push({ rule: 'bad-areas-file', message: `${file} isn't valid YAML: ${(e as Error).message}` });
    return [];
  }
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw)) {
    findings.push({ rule: 'bad-areas-file', message: `${file} should be a list of Areas` });
    return [];
  }
  const areas: Area[] = [];
  for (const [i, item] of raw.entries()) {
    const a = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const { slug, title, summary, status } = a;
    const where = `${file} Area ${i + 1}`;
    if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      findings.push({ rule: 'bad-areas-file', message: `${where} needs a kebab-case \`slug\`` });
      continue;
    }
    if ((RESERVED_AREA_SLUGS as readonly string[]).includes(slug)) {
      findings.push({
        rule: 'reserved-area-slug',
        message: `${file} declares an Area "${slug}", but ${RESERVED_AREA_SLUGS.join(', ')} are reserved for the Track's own folders`,
      });
      continue;
    }
    if (areas.some((x) => x.slug === slug)) {
      findings.push({ rule: 'bad-areas-file', message: `${file} declares the Area "${slug}" twice` });
      continue;
    }
    if (typeof title !== 'string' || !title.trim() || typeof summary !== 'string' || !summary.trim()) {
      findings.push({ rule: 'bad-areas-file', message: `${file} Area "${slug}" needs a \`title\` and a \`summary\`` });
      continue;
    }
    if (!(AREA_STATUSES as readonly unknown[]).includes(status)) {
      findings.push({
        rule: 'bad-areas-file',
        message: `${file} Area "${slug}" has status "${String(status)}"; use ${AREA_STATUSES.join(' | ')}`,
      });
      continue;
    }
    areas.push({ slug, title: title.trim(), summary: summary.trim(), status: status as AreaStatus });
  }
  return areas;
}

/** LANDSCAPE.md's frontmatter, checked against its body. Undefined when the Track has none. */
async function readLandscape(trackDir: string, file: string, findings: LearningFinding[]): Promise<Landscape | undefined> {
  const text = await readFile(path.join(trackDir, 'LANDSCAPE.md'), 'utf8').catch(() => undefined);
  if (text === undefined) return undefined;
  const { data, body } = readFrontmatter(text);
  const regions = Array.isArray(data.regions) ? data.regions.map(String) : [];
  const overlaps = Array.isArray(data.overlaps) ? data.overlaps.filter(Array.isArray).map((group: unknown[]) => group.map(String)) : [];
  const anchors = headingAnchors(body);
  for (const region of regions) {
    if (!anchors.has(region)) {
      findings.push({
        rule: 'region-anchor-missing',
        message: `${file} lists Region "${region}", but no heading in it has the anchor {#${region}}`,
      });
    }
  }
  const curated = data.curated instanceof Date
    ? data.curated
    : typeof data.curated === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.curated) && !Number.isNaN(Date.parse(data.curated))
      ? new Date(data.curated)
      : undefined;
  if (!curated) {
    findings.push({
      rule: 'bad-landscape-file',
      message: `${file} has \`curated\` "${String(data.curated)}"; use the date it was last curated, as YYYY-MM-DD`,
    });
  }
  return { ...(curated ? { curated } : {}), regions, overlaps };
}

/** The `*.html` pages in one of a Track's tutor folders, in filename order, with their titles and Areas. */
async function readTutorPages(trackDir: string, track: string, folder: PublishedFolder): Promise<Lesson[]> {
  const names = (await readdir(path.join(trackDir, folder)).catch(() => [] as string[])).filter((n) => n.endsWith('.html')).sort();
  const pages: Lesson[] = [];
  for (const name of names) {
    const { title, area } = parseTutorHtml(await readFile(path.join(trackDir, folder, name), 'utf8'));
    const id = name.slice(0, -'.html'.length);
    pages.push({ track, id, title: title ?? id, href: tutorPageHref(track, folder, name), ...(area !== undefined ? { area } : {}) });
  }
  return pages;
}

async function readTrack(learningDir: string, slug: string, findings: LearningFinding[]): Promise<Track> {
  const trackDir = path.join(learningDir, slug);
  const rel = (p: string) => `learning/${slug}/${p}`;
  const dates = await firstCommitDates(trackDir);

  const missionText = await readFile(path.join(trackDir, 'MISSION.md'), 'utf8').catch(() => undefined);
  if (missionText === undefined) {
    findings.push({ rule: 'track-mission-missing', message: `learning/${slug}/ has no MISSION.md` });
  }
  const mission = parseMission(missionText ?? '');
  if (missionText !== undefined && !mission.title) {
    findings.push({ rule: 'track-mission-missing', message: `${rel('MISSION.md')} has no "# Mission: <title>" heading` });
  }

  const areas = await readAreas(trackDir, rel('areas.yaml'), findings);

  const records: LearningRecord[] = [];
  const recordNames = (await readdir(path.join(trackDir, 'learning-records')).catch(() => [] as string[]))
    .filter((n) => n.endsWith('.md'))
    .sort();
  for (const name of recordNames) {
    const file = rel(`learning-records/${name}`);
    const named = parseRecordFilename(name);
    if (!named) {
      findings.push({ rule: 'record-filename', message: `${file} isn't named NNNN-<slug>.md` });
      continue;
    }
    const { data, body } = readFrontmatter(await readFile(path.join(trackDir, 'learning-records', name), 'utf8'));
    const title = markdownTitle(body);
    if (!title) findings.push({ rule: 'record-title-missing', message: `${file} has no "# <title>" heading` });
    const status = parseRecordStatus(data.status);
    if (!status) {
      findings.push({
        rule: 'record-status',
        message: `${file} has status "${String(data.status)}"; use active or "superseded by NNNN"`,
      });
    }
    const area = data.area === undefined || data.area === null ? undefined : String(data.area);
    if (area !== undefined && !areas.some((a) => a.slug === area)) {
      findings.push({
        rule: 'unknown-area',
        message: `${file} is in Area "${area}", which ${rel('areas.yaml')} doesn't declare`,
      });
    }
    if (records.some((r) => r.number === named.number)) {
      findings.push({ rule: 'record-filename', message: `${file} reuses record number ${named.id.slice(0, 4)}` });
      continue;
    }
    records.push({
      track: slug,
      id: named.id,
      number: named.number,
      title: title ?? named.id,
      ...(area !== undefined ? { area } : {}),
      ...(status?.supersededBy !== undefined ? { supersededBy: status.supersededBy } : {}),
      date: dates.get(`learning-records/${name}`),
    });
  }
  for (const r of records) {
    if (r.supersededBy !== undefined && !records.some((x) => x.number === r.supersededBy)) {
      findings.push({
        rule: 'broken-ref',
        message: `${rel(`learning-records/${r.id}.md`)} is superseded by LR-${String(r.supersededBy).padStart(4, '0')}, which doesn't exist`,
      });
    }
  }

  const lessons = await readTutorPages(trackDir, slug, 'lessons');
  for (const lesson of lessons) {
    if (lesson.area !== undefined && !areas.some((a) => a.slug === lesson.area)) {
      findings.push({
        rule: 'unknown-area',
        message: `${rel(`lessons/${lesson.id}.html`)} is in Area "${lesson.area}", which ${rel('areas.yaml')} doesn't declare`,
      });
    }
  }
  const reference: TutorPage[] = (await readTutorPages(trackDir, slug, 'reference')).map(({ area: _, ...page }) => page);
  const landscape = await readLandscape(trackDir, rel('LANDSCAPE.md'), findings);

  return {
    slug,
    title: mission.title ?? slug,
    missionLine: mission.missionLine,
    started: oldest(dates.values()),
    areas,
    records,
    lessons,
    reference,
    ...(landscape ? { landscape } : {}),
  };
}

async function load(contentRoot: string): Promise<Learning> {
  const learningDir = path.join(contentRoot, 'learning');
  const findings: LearningFinding[] = [];
  const tracks: Track[] = [];
  const names = await readdir(learningDir, { withFileTypes: true }).catch(() => []);
  for (const item of names.filter((d) => d.isDirectory() && !d.name.startsWith('.')).sort((a, b) => a.name.localeCompare(b.name))) {
    tracks.push(await readTrack(learningDir, item.name, findings));
  }
  return { tracks, findings };
}

/** A file in one of a Track's published folders (lessons/, reference/, assets/). */
export interface TutorFile {
  track: string;
  folder: PublishedFolder;
  /** Its path inside the folder, with `/` separators. */
  file: string;
  /** Its absolute path on disk. */
  source: string;
}

async function filesUnder(dir: string, prefix = ''): Promise<{ file: string; source: string }[]> {
  const found: { file: string; source: string }[] = [];
  const items = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const item of items.filter((d) => !d.name.startsWith('.')).sort((a, b) => a.name.localeCompare(b.name))) {
    const source = path.join(dir, item.name);
    const file = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) found.push(...(await filesUnder(source, file)));
    else if (item.isFile()) found.push({ file, source });
  }
  return found;
}

/**
 * Every file the site publishes as it is from the Tracks' lessons/, reference/
 * and assets/ folders (dotfiles skipped). Nothing else in a teach workspace,
 * NOTES.md above all, is published this way.
 */
export async function readTutorFiles(contentRoot: string): Promise<TutorFile[]> {
  const { tracks } = await readLearning(contentRoot);
  const files: TutorFile[] = [];
  for (const track of tracks) {
    for (const folder of PUBLISHED_FOLDERS) {
      const dir = path.join(contentRoot, 'learning', track.slug, folder);
      for (const { file, source } of await filesUnder(dir)) files.push({ track: track.slug, folder, file, source });
    }
  }
  return files;
}

const cache = new Map<string, Promise<Learning>>();

/** Every Track under <contentRoot>/learning/, read once per build. */
export function readLearning(contentRoot: string): Promise<Learning> {
  let found = cache.get(contentRoot);
  if (!found) {
    found = load(contentRoot);
    cache.set(contentRoot, found);
  }
  return found;
}

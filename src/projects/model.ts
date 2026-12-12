// Projects and Prototypes as plain data, and the views derived from them.
// No I/O here: ./load.ts reads the Stubs and meilabs files and builds these.
//
// A Stub (projects/<id>.yaml or prototypes/<id>.yaml under the content root)
// names `repo: owner/name`. The build fetches that repo's meilabs.yaml and
// merges the Stub over it (Stub fields win), then checks the result against
// the schemas below.
import { z } from 'astro/zod';
import type { Milestone, SubIssue } from '../github/types.ts';
import { PART_STATES, pageBlock, type CustomLink, type PartState, type ProjectPage } from './page.ts';
import type { ResolvedModel } from './model-views.ts';

export const PROJECT_STATUSES = ['idea', 'active', 'paused', 'shipped', 'abandoned'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROTOTYPE_VERDICTS = ['confirmed', 'refuted', 'inconclusive', 'open'] as const;
export type PrototypeVerdict = (typeof PROTOTYPE_VERDICTS)[number];

/** The kinds of item a Stub can be, and the folder its Stubs live in. */
export const ITEM_KINDS = ['project', 'prototype'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const STUB_FOLDERS: Record<ItemKind, string> = { project: 'projects', prototype: 'prototypes' };

/** A Stub's file, relative to the content root, as findings name it: "projects/<id>.yaml". */
export const stubFile = (id: string, kind: ItemKind = 'project') => `${STUB_FOLDERS[kind]}/${id}.yaml`;

/** The file each repo keeps its fields in. */
export const MEILABS_FILE = 'meilabs.yaml';

const text = z.string().trim().min(1);
const url = z.url({ protocol: /^https?$/ });

const links = z.strictObject({ repo: url.optional(), live: url.optional() }).default({});

/** A Milestone's code: M, digits, an optional letter ("M10", "M4b"). */
const MILESTONE_CODE = /M\d+[A-Za-z]?/;
const milestoneCode = z
  .string()
  .regex(new RegExp(`^${MILESTONE_CODE.source}$`), 'a Milestone code is M, digits and an optional letter, like M10 or M4b');

/**
 * A GitHub milestone's title as a Milestone's code and name: "M10 Print
 * requests, Phase 2" is M10, "Print requests, Phase 2" (a colon after the code
 * is dropped too). A title without a code is a name alone.
 */
export function milestoneTitle(title: string): RowLabel {
  const match = new RegExp(`^(${MILESTONE_CODE.source}):?(?:\\s+(.*))?$`).exec(title.trim());
  if (!match) return { name: title.trim() };
  return { code: match[1], name: match[2]?.trim() || undefined };
}

/**
 * A written Build log row: a Milestone (code, with or without a name) or
 * another item (name only), with its `status` (the meilabs file's word; it's
 * the row's state in code).
 */
const logRow = z
  .strictObject({ code: milestoneCode.optional(), name: text.optional(), status: z.enum(PART_STATES) })
  .refine((r) => r.code || r.name, 'a Build log row needs a code, a name or both');

/** Why a failed item stopped, and what it taught me, for its stamp, box and banner. */
const failure = {
  why: text.optional(),
  taught: text.optional(),
};

/** Fields a meilabs file (or a Stub) may set that aren't the item's own. */
const IGNORED = ['repo', 'private', 'skills'] as const;

export const projectFields = z.object({
  name: text,
  summary: text,
  status: z.enum(PROJECT_STATUSES),
  links,
  started: z.coerce.date().optional(),
  tags: z.array(text).default([]),
  'grew-from-prototype': text.optional(),
  /** The Track and Area it belongs to, as slugs. Linked once Tracks exist. */
  track: text.optional(),
  area: text.optional(),
  ...failure,
  /** Bench notes' numbers, as value and label pairs: written in the meilabs file, or the Stub, never guessed. */
  stats: z.array(z.strictObject({ value: z.union([text, z.number()]).transform(String), label: text })).default([]),
  /**
   * Decision records, written in the meilabs file by a repo without an ADR
   * folder. Written wins: when given, the folder isn't read (./decisions.ts).
   */
  decisions: z.array(z.strictObject({ number: z.number().int().positive(), title: text })).optional(),
  /** Overrides of what the build works out from the repo (./facts.ts): its languages and latest release's tag. */
  languages: z.array(text).optional(),
  release: text.optional(),
  /**
   * The Build log (./build-log.ts): the Roadmap issue's number, Milestones
   * from before the Roadmap (in place of the closed GitHub milestones off it),
   * or a written log that replaces all of it. Milestones are GitHub milestones
   * (docs/adr/0001), so `milestones:` is refused rather than ignored.
   */
  roadmap: z.number().int().positive().optional(),
  milestones: z
    .never({ error: 'Milestones are GitHub milestones in the repo now (docs/adr/0001); remove milestones: and name them on GitHub' })
    .optional(),
  history: z.array(z.strictObject({ code: milestoneCode, name: text, status: z.enum(PART_STATES) })).optional(),
  'build-log': z.array(logRow).optional(),
  /** How the Project page is presented (./page.ts). Written in the Stub. */
  page: pageBlock.optional(),
});

export const prototypeFields = z.object({
  name: text,
  question: text,
  summary: text,
  verdict: z.enum(PROTOTYPE_VERDICTS),
  /** The answer to the question, once there is one. */
  answer: text.optional(),
  links,
  started: z.coerce.date().optional(),
  ...failure,
});

/** What a Build log row is called: a Milestone code, a name, or both, never neither. */
export type RowLabel = { code: string; name?: string } | { code?: undefined; name: string };

/** A written Build log row, as `history:` and `build-log:` give it. */
export type WrittenLogRow = RowLabel & { state: PartState };

/** A written row's `status`, as the meilabs file writes it, as its state. */
const toLogRow = ({ code, name, status }: z.infer<typeof logRow>): WrittenLogRow =>
  // logRow refuses a row with neither a code nor a name.
  code ? { code, name, state: status } : { name: name!, state: status };

/** One of Bench notes' numbers: "142", "issues closed". */
export interface Stat {
  value: string;
  label: string;
}

/** A hard-to-reverse choice written down with its reason: "0003", "No deletes, only reversals". */
export interface DecisionRecord {
  number: number;
  title: string;
  /** Its file in the repo ("docs/adr/0003-no-deletes.md"), when it's read from the ADR folder. */
  path?: string;
}

interface ItemBase {
  id: string;
  /** "owner/name", from the Stub. */
  repo: string;
  /** A private repo: its page shows "private repo", with no repo link and no commit history. */
  private: boolean;
}

export interface Project extends ItemBase {
  kind: 'project';
  name: string;
  summary: string;
  status: ProjectStatus;
  links: { repo?: string; live?: string };
  started?: Date;
  tags: string[];
  grewFromPrototype?: string;
  track?: string;
  area?: string;
  why?: string;
  taught?: string;
  /** Bench notes' stats, as written. */
  stats: Stat[];
  /**
   * Its Decision records: the meilabs file's `decisions:`, else read from the
   * repo's ADR folder (./decisions.ts). [] when there are none.
   */
  decisions: DecisionRecord[];
  /** Whether `decisions` is written (the meilabs file's or Stub's `decisions:`), not read from the ADR folder. */
  decisionsWritten: boolean;
  /** Written languages, over the ones GitHub reports. */
  languages?: string[];
  /** A written latest release tag, over the repo's. */
  release?: string;
  /** The Roadmap issue's number in the repo. */
  roadmap?: number;
  /** The Roadmap's items, its sub-issues in order, read from the repo when `roadmap` is set; [] otherwise. */
  roadmapItems: SubIssue[];
  /** The repo's GitHub milestones, read when the catalog loads unless `buildLog` is written; [] otherwise. */
  milestones: Milestone[];
  /** Milestones from before the Roadmap, first in the Build log, in place of the closed milestones off the Roadmap; absent when not written (written as [], it hides them). */
  history?: WrittenLogRow[];
  /** A written Build log, in place of the one worked out from the Roadmap and history. */
  buildLog?: WrittenLogRow[];
  /** The Stub's `page:` block. Without it, the Project page is the plain one. */
  page?: ProjectPage;
  /** Where its page's Model views load their models from, by manifest path, worked out when the catalog loads (./model-views.ts); {} until then. */
  models: Record<string, ResolvedModel>;
}

export interface Prototype extends ItemBase {
  kind: 'prototype';
  name: string;
  question: string;
  summary: string;
  verdict: PrototypeVerdict;
  answer?: string;
  links: { repo?: string; live?: string };
  started?: Date;
  why?: string;
  taught?: string;
}

export type Item = Project | Prototype;

export interface Catalog {
  projects: Project[];
  prototypes: Prototype[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * A Stub merged over its fetched meilabs file: Stub fields win. `links` is
 * merged one level down, so a Stub can set `links.live` and keep the
 * fetched `links.repo`.
 */
export function mergeStub(fetched: Record<string, unknown>, stub: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...fetched, ...stub };
  if (isRecord(fetched.links) || isRecord(stub.links)) {
    merged.links = { ...(isRecord(fetched.links) ? fetched.links : {}), ...(isRecord(stub.links) ? stub.links : {}) };
  }
  for (const key of IGNORED) delete merged[key];
  return merged;
}

/** Where a Project's repo is and whether it's private: all the private-repo-leak rule needs. */
export type RepoPrivacy = Pick<Project, 'private' | 'repo'>;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The first link in `text` into the repo (github.com/<owner>/<repo>, or anything under it), if any. */
export function linkIntoRepo(text: string, repo: string): string | undefined {
  const intoRepo = new RegExp(`(?:https?://)?(?:www\\.)?github\\.com/${escapeRegExp(repo)}(?![\\w.-])\\S*`, 'i');
  return text.match(intoRepo)?.[0];
}

/** The address of a public repo on GitHub. */
export const repoUrl = (repo: string) => `https://github.com/${repo}`;

/** A Project from its id, repo and merged, checked fields. A public repo links to itself unless `links.repo` says otherwise. */
export function toProject(id: string, repo: string, isPrivate: boolean, f: z.infer<typeof projectFields>): Project {
  return {
    kind: 'project',
    id,
    repo,
    private: isPrivate,
    name: f.name,
    summary: f.summary,
    status: f.status,
    links: withRepoLink(f.links, repo, isPrivate),
    started: f.started,
    tags: f.tags,
    grewFromPrototype: f['grew-from-prototype'],
    track: f.track,
    area: f.area,
    why: f.why,
    taught: f.taught,
    stats: f.stats,
    decisions: f.decisions ?? [],
    decisionsWritten: f.decisions !== undefined,
    languages: f.languages,
    release: f.release,
    roadmap: f.roadmap,
    roadmapItems: [],
    milestones: [],
    history: f.history?.map(toLogRow),
    buildLog: f['build-log']?.map(toLogRow),
    page: f.page,
    models: {},
  };
}

export function toPrototype(id: string, repo: string, isPrivate: boolean, f: z.infer<typeof prototypeFields>): Prototype {
  return {
    kind: 'prototype',
    id,
    repo,
    private: isPrivate,
    name: f.name,
    question: f.question,
    summary: f.summary,
    verdict: f.verdict,
    answer: f.answer,
    links: withRepoLink(f.links, repo, isPrivate),
    started: f.started,
    why: f.why,
    taught: f.taught,
  };
}

function withRepoLink(l: { repo?: string; live?: string }, repo: string, isPrivate: boolean) {
  return isPrivate ? { live: l.live } : { ...l, repo: l.repo ?? repoUrl(repo) };
}

/** How a Prototype's verdict reads on the site: `open` is "Running". */
export function verdictLabel(verdict: PrototypeVerdict): string {
  return verdict === 'open' ? 'Running' : verdict[0].toUpperCase() + verdict.slice(1);
}

/** The status word an item shows in lists and drawers. */
export function itemStatus(item: Item): string {
  return item.kind === 'project' ? item.status : verdictLabel(item.verdict).toLowerCase();
}

/** The stamp a failed item carries in every list, and on its page's banner. */
export function itemFailureStamp(item: Item): string | undefined {
  if (item.kind === 'project') return item.status === 'abandoned' ? 'Abandoned' : undefined;
  return item.verdict === 'refuted' ? 'Refuted' : undefined;
}

/** The Projects that grew from a Prototype (the link is stored only on the Project). */
export function ledTo(catalog: Catalog, prototypeId: string): Project[] {
  return catalog.projects.filter((p) => p.grewFromPrototype === prototypeId);
}

/** The Prototype a Project grew from, if any. */
export function grewFrom(catalog: Catalog, project: Project): Prototype | undefined {
  return project.grewFromPrototype ? catalog.prototypes.find((p) => p.id === project.grewFromPrototype) : undefined;
}

/** Entries whose `about:` names the item. */
export function entriesAbout<T extends { data: { about: unknown[] } }>(entries: readonly T[], item: Item): T[] {
  return entries.filter((e) =>
    e.data.about.some((ref) => isRecord(ref) && Object.keys(ref).length === 1 && ref[item.kind] === item.id),
  );
}

/** Items newest first by `started`; undated ones (ideas) after, by name. */
export function newestFirst<T extends Item>(items: readonly T[]): T[] {
  return [...items].sort(
    (a, b) =>
      (b.started?.getTime() ?? -Infinity) - (a.started?.getTime() ?? -Infinity) || a.name.localeCompare(b.name),
  );
}

/** An address without its scheme or trailing slash, as a link reads: "widget.meilabs.dev". */
export const bareUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

/** An item's page. */
export const itemHref = (item: Pick<Item, 'kind' | 'id'>) => `/${STUB_FOLDERS[item.kind]}/${item.id}/`;

/** The catalog item a Custom section's link names, or undefined for an outside link. */
export function catalogRef(link: CustomLink): { kind: ItemKind; id: string } | undefined {
  if ('project' in link) return { kind: 'project', id: link.project };
  if ('prototype' in link) return { kind: 'prototype', id: link.prototype };
  return undefined;
}

/** The catalog item with this kind and id, if there is one. */
export function findItem(catalog: Catalog, kind: ItemKind, id: string): Item | undefined {
  return (kind === 'project' ? catalog.projects : catalog.prototypes).find((item) => item.id === id);
}

/**
 * What a Custom section's link shows and where it goes: an outside link its
 * label and address, a catalog item its name and page. Undefined for an
 * unknown item, which has already failed the build (./load.ts).
 */
export function customLinkTarget(link: CustomLink, catalog: Catalog): { label: string; href: string } | undefined {
  const ref = catalogRef(link);
  if (!ref) return 'url' in link ? { label: link.label, href: link.url } : undefined;
  const item = findItem(catalog, ref.kind, ref.id);
  return item && { label: item.name, href: itemHref(item) };
}

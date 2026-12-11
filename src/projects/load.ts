// Loads Projects and Prototypes: reads each Stub, fetches its repo's meilabs
// file through the GitHub source, merges the Stub over it and checks it.
// Problems come back as build rule findings, not exceptions, so the build
// rule (src/build-rules/projects.ts) can print all of them at once.
//
// Per Stub, in order:
//   1. read the Stub          Stub-invalid
//   2. resolveAccess()        `private: true` vs GitHub's visibility:
//                             visibility-mismatch, repo-unreadable
//   3. fetch the meilabs file missing-meilabs-file, repo-unreadable
//   4. merge, check fields    page-on-prototype, page-in-meilabs-file,
//                             invalid-page-block (the Stub's `page:` block,
//                             ./page.ts), invalid-meilabs-file
//   5. read from the repo     a Project's Decision records from its ADR folder,
//                             unless `decisions:` is written (./decisions.ts),
//                             its Roadmap's items, and its GitHub milestones
//                             unless `build-log:` is written: repo-unreadable,
//                             missing-roadmap
//   6. the image folder       missing-image, sketch-fixed-colour (./images.ts);
//                             invalid-wordmark, unsafe-wordmark, and the
//                             wordmark-fixed-colours warning (./wordmark.ts);
//                             private-repo-leak for a private Sketch or
//                             Wordmark
//   6b. Model views           where each `model:` loads from (./model-views.ts);
//                             unreadable-model for a private repo's model
//                             the build can't copy; the model-not-on-main
//                             warning (a public repo's manifest isn't on
//                             main) and the too-many-model-views warning
//                             (more than 8 on one page)
// Then over the whole catalog:
//   7. cross refs             broken-ref (grew-from-prototype, page.custom),
//                             missing-decision-record (page.bench.featured),
//                             duplicate-heading (page.custom[].heading vs the
//                             fixed section titles and each other)
//   8. itemChecks             per-item checks, incl. the leak guard (private-repo-leak)
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { missingImages, sketchFindings } from './images.ts';
import { wordmarkFindings } from './wordmark.ts';
import { MissingIssueError, RepoUnreadableError, type GitHubSource, type Visibility } from '../github/index.ts';
import type { Finding } from '../build-rules/index.ts';
import { missingFeatured, readDecisionRecords } from './decisions.ts';
import { customLinks, duplicateHeadings } from './page.ts';
import { resolveModels } from './model-views.ts';
import {
  ITEM_KINDS,
  catalogRef,
  findItem,
  MEILABS_FILE,
  STUB_FOLDERS,
  mergeStub,
  newestFirst,
  projectFields,
  prototypeFields,
  toProject,
  linkIntoRepo,
  stubFile,
  toPrototype,
  type Catalog,
  type Item,
  type ItemKind,
  type Project,
} from './model.ts';

export interface LoadContext {
  contentRoot: string;
  github: GitHubSource;
}

export interface LoadResult {
  /** Each list newest first. */
  catalog: Catalog;
  errors: Finding[];
  /** Findings that don't fail the build, such as a Wordmark that may vanish on one theme. */
  warnings: Finding[];
}

export interface Stub {
  kind: ItemKind;
  id: string;
  /** e.g. "projects/widget.yaml" */
  file: string;
  repo: string;
  fields: Record<string, unknown>;
}

/** How a Stub's repo may be read and shown. */
interface Access {
  private: boolean;
}

const REPO = /^[\w.-]+\/[\w.-]+$/;

/** The ids of the Stubs of one kind (the file names, without .yaml), sorted. */
export async function stubIds(contentRoot: string, kind: ItemKind): Promise<string[]> {
  const names = await readdir(path.join(contentRoot, STUB_FOLDERS[kind])).catch(() => [] as string[]);
  return names.filter((n) => n.endsWith('.yaml')).map((n) => n.slice(0, -'.yaml'.length)).sort();
}

async function readStubs(contentRoot: string, kind: ItemKind, errors: Finding[]): Promise<Stub[]> {
  const stubs: Stub[] = [];
  for (const id of await stubIds(contentRoot, kind)) {
    const file = stubFile(id, kind);
    let data: unknown;
    try {
      data = parseYaml(await readFile(path.join(contentRoot, file), 'utf8'));
    } catch (e) {
      errors.push({ rule: 'stub-invalid', message: `${file} isn't valid YAML: ${(e as Error).message}` });
      continue;
    }
    const fields = data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
    if (typeof fields.repo !== 'string' || !REPO.test(fields.repo)) {
      errors.push({ rule: 'stub-invalid', message: `${file} needs "repo: owner/name"` });
      continue;
    }
    stubs.push({ kind, id, file, repo: fields.repo, fields });
  }
  return stubs;
}

/** Every valid Stub, projects then prototypes. Stub problems are reported by loadCatalog. */
export async function readAllStubs(contentRoot: string): Promise<Stub[]> {
  const stubs: Stub[] = [];
  for (const kind of ITEM_KINDS) stubs.push(...(await readStubs(contentRoot, kind, [])));
  return stubs;
}

/**
 * The repos named by valid Stubs of every kind, once each, with whether any
 * Stub marks it `private: true`. For finders that only need the repos (Repo
 * skills); Stub problems are reported by loadCatalog.
 */
export async function stubRepos(contentRoot: string): Promise<{ repo: string; markedPrivate: boolean }[]> {
  const repos = new Map<string, boolean>();
  for (const stub of await readAllStubs(contentRoot)) {
    repos.set(stub.repo, (repos.get(stub.repo) ?? false) || stub.fields.private === true);
  }
  return [...repos].map(([repo, markedPrivate]) => ({ repo, markedPrivate }));
}

/**
 * How the Stub's repo may be read and shown. A Stub marks a private repo
 * with `private: true`; GitHub's word on the visibility is checked against
 * it, so a private repo is never treated as public. (A Stub may mark a
 * public repo private: that only hides more.)
 */
async function resolveAccess(stub: Stub, github: GitHubSource, errors: Finding[]): Promise<Access | null> {
  const markedPrivate = stub.fields.private === true;
  let visibility: Visibility;
  try {
    visibility = await github.getVisibility(stub.repo);
  } catch (e) {
    if (!(e instanceof RepoUnreadableError)) throw e;
    errors.push(unreadable(stub, e, markedPrivate));
    return null;
  }
  if (visibility === 'private' && !markedPrivate) {
    errors.push({
      rule: 'visibility-mismatch',
      message: `${stub.file}: GitHub says ${stub.repo} is private, but the Stub doesn't say "private: true"`,
    });
    return null;
  }
  return { private: markedPrivate || visibility === 'private' };
}

function unreadable(stub: Stub, e: RepoUnreadableError, markedPrivate: boolean): Finding {
  const hint = markedPrivate ? ' (has the read-only token expired, or does it not list this repo?)' : '';
  return { rule: 'repo-unreadable', message: `${stub.file}: ${e.message}${hint}` };
}

async function fetchMeilabsFile(stub: Stub, github: GitHubSource, errors: Finding[]): Promise<Record<string, unknown> | null> {
  let source: string | null;
  try {
    source = await github.readFile(stub.repo, MEILABS_FILE);
  } catch (e) {
    if (!(e instanceof RepoUnreadableError)) throw e;
    errors.push({ rule: 'repo-unreadable', message: `${stub.file}: ${e.message}` });
    return null;
  }
  if (source === null) {
    errors.push({ rule: 'missing-meilabs-file', message: `${stub.file}: ${stub.repo} has no ${MEILABS_FILE}` });
    return null;
  }
  let data: unknown;
  try {
    data = parseYaml(source);
  } catch (e) {
    errors.push({ rule: 'invalid-meilabs-file', message: `${stub.repo}/${MEILABS_FILE} isn't valid YAML: ${(e as Error).message}` });
    return null;
  }
  return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
}

/** A field as the Owner writes it: "page.chips[0].state". */
const fieldPath = (at: readonly PropertyKey[]) =>
  at.map((k, i) => (typeof k === 'number' ? `[${k}]` : `${i === 0 ? '' : '.'}${String(k)}`)).join('');

function toItem(stub: Stub, access: Access, fetched: Record<string, unknown>, errors: Finding[]): Item | null {
  if (stub.kind === 'prototype' && 'page' in stub.fields) {
    errors.push({ rule: 'page-on-prototype', message: `${stub.file}: a Prototype Stub can't have a page: block (only Projects have one)` });
    return null;
  }
  if ('page' in fetched) {
    errors.push({
      rule: 'page-in-meilabs-file',
      message: `${stub.repo}/${MEILABS_FILE}: page: a page: block is presentation, so it belongs in the Stub, ${stub.file}, not the repo's meilabs file`,
    });
    return null;
  }
  const merged = mergeStub(fetched, stub.fields);
  const parsed = stub.kind === 'project'
    ? projectFields.safeParse(merged)
    : prototypeFields.safeParse(merged);
  if (!parsed.success) {
    const describe = (issues: typeof parsed.error.issues) =>
      issues.map((i) => `${fieldPath(i.path) || '(top)'}: ${i.message}`).join('; ');
    const inPage = parsed.error.issues.filter((i) => i.path[0] === 'page');
    const rest = parsed.error.issues.filter((i) => i.path[0] !== 'page');
    if (inPage.length > 0) errors.push({ rule: 'invalid-page-block', message: `${stub.file}: ${describe(inPage)}` });
    if (rest.length > 0) {
      errors.push({ rule: 'invalid-meilabs-file', message: `${stub.file} (with ${stub.repo}/${MEILABS_FILE}): ${describe(rest)}` });
    }
    return null;
  }
  return 'question' in parsed.data
    ? toPrototype(stub.id, stub.repo, access.private, parsed.data)
    : toProject(stub.id, stub.repo, access.private, parsed.data);
}

/**
 * What a Project's page reads from its repo's conventions, read here so a
 * problem is a finding, not a failed page: its Decision records from the ADR
 * folder (unless the meilabs file or Stub writes `decisions:`), its
 * Roadmap's items and its GitHub milestones (unless it writes `build-log:`).
 * False when the Project can't be shown.
 */
async function readFromRepo(project: Project, stub: Stub, github: GitHubSource, errors: Finding[]): Promise<boolean> {
  try {
    if (!project.decisionsWritten) project.decisions = await readDecisionRecords(github, stub.repo);
    if (project.roadmap) project.roadmapItems = await github.listSubIssues(stub.repo, project.roadmap);
    if (!project.buildLog) project.milestones = await github.listMilestones(stub.repo);
    return true;
  } catch (e) {
    if (e instanceof RepoUnreadableError) errors.push(unreadable(stub, e, project.private));
    else if (e instanceof MissingIssueError) {
      errors.push({
        rule: 'missing-roadmap',
        message: `${stub.file} (with ${stub.repo}/${MEILABS_FILE}): roadmap: ${stub.repo} has no issue #${e.number} to read the Roadmap from`,
      });
    } else throw e;
    return false;
  }
}

/** Checks one loaded item against the whole catalog. */
export type ItemCheck = (item: Item, catalog: Catalog) => Finding[];

const grewFromKnownPrototype: ItemCheck = (item, catalog) =>
  item.kind === 'project' && item.grewFromPrototype && !findItem(catalog, 'prototype', item.grewFromPrototype)
    ? [{
        rule: 'broken-ref',
        message: `${stubFile(item.id)} grew from prototype "${item.grewFromPrototype}", which doesn't exist`,
      }]
    : [];

/** Every catalog item a Project page's Custom sections link to must exist. */
const customLinksKnownItems: ItemCheck = (item, catalog) => {
  if (item.kind !== 'project' || !item.page) return [];
  return customLinks(item.page).flatMap(({ field, link }) => {
    const ref = catalogRef(link);
    return !ref || findItem(catalog, ref.kind, ref.id)
      ? []
      : [{
          rule: 'broken-ref',
          message: `${stubFile(item.id)}: ${field} names ${ref.kind} "${ref.id}", which doesn't exist`,
        }];
  });
};

/** Every Decision record a Project page features must exist. */
const featuredDecisionRecordsExist: ItemCheck = (item) => {
  if (item.kind !== 'project') return [];
  return missingFeatured(item).map(({ index, number }) => ({
    rule: 'missing-decision-record',
    message: `${stubFile(item.id)}: page.bench.featured[${index}] names Decision record ${number}, which ${item.repo} doesn't have`,
  }));
};

/**
 * A Project page's headings, and so its anchors, must be unique: no Custom
 * section headed like a fixed section or another Custom section.
 */
const customHeadingsUnique: ItemCheck = (item) => {
  if (item.kind !== 'project' || !item.page) return [];
  return duplicateHeadings(item.page).map(({ index, repeats }) => ({
    rule: 'duplicate-heading',
    message: `${stubFile(item.id)}: page.custom[${index}].heading repeats ${
      'fixed' in repeats ? `the "${repeats.fixed}" section's title` : `page.custom[${repeats.custom}].heading`
    }`,
  }));
};

/** An item's fields that aren't written text: its repo's name, and what's read from the repo (its links are never shown for a private one). */
const NOT_WRITTEN = new Set(['repo', 'roadmapItems', 'milestones', 'models']);

/** An item's own fields under the name the Owner writes them with, where that differs. */
const WRITTEN_NAMES: Record<string, string> = { grewFromPrototype: 'grew-from-prototype', buildLog: 'build-log' };

/**
 * Every string an item shows, with the field it's in as the Owner writes it
 * ("summary", "links.live", "build-log[0].name").
 */
function shownText(value: unknown, at = ''): [string, string][] {
  if (typeof value === 'string') return [[at, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => shownText(v, `${at}[${i}]`));
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.entries(value).flatMap(([k, v]) =>
      at === '' && NOT_WRITTEN.has(k) ? [] : shownText(v, at ? `${at}.${k}` : (WRITTEN_NAMES[k] ?? k)),
    );
  }
  return [];
}

/**
 * The leak guard: a private item must never link into its own repo
 * (github.com/<owner>/<repo>/…). The message names the field, not the link:
 * CI logs are public, and the link may come from the private repo's meilabs file.
 */
const privateRepoNotLinked: ItemCheck = (item) => {
  if (!item.private) return [];
  return shownText(item).flatMap(([field, value]) =>
    linkIntoRepo(value, item.repo)
      ? [{
          rule: 'private-repo-leak',
          message: `${stubFile(item.id, item.kind)}: ${field} (from the Stub or ${item.repo}'s ${MEILABS_FILE}) links into the private repo ${item.repo}`,
        }]
      : [],
  );
};

/** Every check run over each loaded item. Add new ones here. */
export const itemChecks: ItemCheck[] = [grewFromKnownPrototype, customLinksKnownItems, featuredDecisionRecordsExist, customHeadingsUnique, privateRepoNotLinked];

export async function loadCatalog({ contentRoot, github }: LoadContext): Promise<LoadResult> {
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  const catalog: Catalog = { projects: [], prototypes: [] };
  for (const kind of ITEM_KINDS) {
    for (const stub of await readStubs(contentRoot, kind, errors)) {
      const access = await resolveAccess(stub, github, errors);
      if (!access) continue;
      const fetched = await fetchMeilabsFile(stub, github, errors);
      if (!fetched) continue;
      const item = toItem(stub, access, fetched, errors);
      if (item?.kind === 'project') {
        if (!(await readFromRepo(item, stub, github, errors))) continue;
        const wordmark = await wordmarkFindings(contentRoot, item);
        errors.push(...(await missingImages(contentRoot, item)), ...(await sketchFindings(contentRoot, item)), ...wordmark.errors);
        warnings.push(...wordmark.warnings);
        const models = await resolveModels(item, github);
        item.models = models.models;
        errors.push(...models.errors);
        warnings.push(...models.warnings);
        catalog.projects.push(item);
      }
      else if (item?.kind === 'prototype') catalog.prototypes.push(item);
    }
  }
  for (const item of [...catalog.projects, ...catalog.prototypes]) {
    for (const check of itemChecks) errors.push(...check(item, catalog));
  }
  return { catalog: { projects: newestFirst(catalog.projects), prototypes: newestFirst(catalog.prototypes) }, errors, warnings };
}

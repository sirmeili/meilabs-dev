// Loads Projects and Prototypes: reads each stub, fetches its repo's meilabs
// file through the GitHub source, merges the stub over it and checks it.
// Problems come back as build rule findings, not exceptions, so the build
// rule (src/build-rules/projects.ts) can print all of them at once.
//
// Per stub, in order:
//   1. read the stub          stub-invalid
//   2. resolveAccess()        `private: true` vs GitHub's visibility:
//                             visibility-mismatch, repo-unreadable
//   3. fetch the meilabs file missing-meilabs-file, repo-unreadable
//   4. merge, check fields    page-on-prototype, invalid-page-block (the Stub's
//                             `page:` block, ./page.ts), invalid-meilabs-file
//   5. the image folder       missing-image, sketch-fixed-colour (./images.ts)
//   6. Decision records       read from the repo's ADR folder for a Project
//                             with a page and no written `decisions:`
//                             (./decisions.ts): repo-unreadable
// Then over the whole catalog:
//   7. cross refs             broken-ref (grew-from-prototype, page.rendered-with),
//                             missing-decision-record (page.bench.featured)
//   8. itemChecks             per-item checks, incl. the leak guard (private-repo-leak)
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { fixedColourSketch, missingImages } from './images.ts';
import { RepoUnreadableError, type GitHubSource, type Visibility } from '../github/index.ts';
import type { Finding } from '../build-rules/index.ts';
import { missingFeatured, readDecisionRecords } from './decisions.ts';
import {
  ITEM_KINDS,
  MEILABS_FILE,
  STUB_FOLDERS,
  mergeStub,
  newestFirst,
  projectFields,
  prototypeFields,
  toProject,
  toPrototype,
  type Catalog,
  type Item,
  type ItemKind,
} from './model.ts';

export interface LoadContext {
  contentRoot: string;
  github: GitHubSource;
}

export interface LoadResult {
  /** Each list newest first. */
  catalog: Catalog;
  errors: Finding[];
}

export interface Stub {
  kind: ItemKind;
  id: string;
  /** e.g. "projects/widget.yaml" */
  file: string;
  repo: string;
  fields: Record<string, unknown>;
}

/** How a stub's repo may be read and shown. */
interface Access {
  private: boolean;
}

const REPO = /^[\w.-]+\/[\w.-]+$/;

/** The ids of the stubs of one kind (the file names, without .yaml), sorted. */
export async function stubIds(contentRoot: string, kind: ItemKind): Promise<string[]> {
  const names = await readdir(path.join(contentRoot, STUB_FOLDERS[kind])).catch(() => [] as string[]);
  return names.filter((n) => n.endsWith('.yaml')).map((n) => n.slice(0, -'.yaml'.length)).sort();
}

async function readStubs(contentRoot: string, kind: ItemKind, errors: Finding[]): Promise<Stub[]> {
  const stubs: Stub[] = [];
  for (const id of await stubIds(contentRoot, kind)) {
    const file = `${STUB_FOLDERS[kind]}/${id}.yaml`;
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

/** Every valid stub, projects then prototypes. Stub problems are reported by loadCatalog. */
export async function readAllStubs(contentRoot: string): Promise<Stub[]> {
  const stubs: Stub[] = [];
  for (const kind of ITEM_KINDS) stubs.push(...(await readStubs(contentRoot, kind, [])));
  return stubs;
}

/**
 * The repos named by valid stubs of every kind, once each, with whether any
 * stub marks it `private: true`. For finders that only need the repos (Repo
 * skills); stub problems are reported by loadCatalog.
 */
export async function stubRepos(contentRoot: string): Promise<{ repo: string; markedPrivate: boolean }[]> {
  const repos = new Map<string, boolean>();
  for (const stub of await readAllStubs(contentRoot)) {
    repos.set(stub.repo, (repos.get(stub.repo) ?? false) || stub.fields.private === true);
  }
  return [...repos].map(([repo, markedPrivate]) => ({ repo, markedPrivate }));
}

/**
 * How the stub's repo may be read and shown. A stub marks a private repo
 * with `private: true`; GitHub's word on the visibility is checked against
 * it, so a private repo is never treated as public. (A stub may mark a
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
      message: `${stub.file}: GitHub says ${stub.repo} is private, but the stub doesn't say "private: true"`,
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
    errors.push({ rule: 'page-on-prototype', message: `${stub.file}: a Prototype stub can't have a page: block (only Projects have one)` });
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

/** Checks one loaded item against the whole catalog. */
export type ItemCheck = (item: Item, catalog: Catalog) => Finding[];

const grewFromKnownPrototype: ItemCheck = (item, catalog) =>
  item.kind === 'project' && item.grewFromPrototype && !catalog.prototypes.some((p) => p.id === item.grewFromPrototype)
    ? [{
        rule: 'broken-ref',
        message: `${STUB_FOLDERS.project}/${item.id}.yaml grew from prototype "${item.grewFromPrototype}", which doesn't exist`,
      }]
    : [];

/** Every catalog item a Project page's "Rendered with it" names must exist. */
const renderedWithKnownItems: ItemCheck = (item, catalog) => {
  if (item.kind !== 'project' || !item.page) return [];
  return item.page['rendered-with'].flatMap((ref, i) => {
    if ('url' in ref) return [];
    const [kind, id] = 'project' in ref ? (['project', ref.project] as const) : (['prototype', ref.prototype] as const);
    const known = kind === 'project' ? catalog.projects : catalog.prototypes;
    return known.some((other) => other.id === id)
      ? []
      : [{
          rule: 'broken-ref',
          message: `${STUB_FOLDERS.project}/${item.id}.yaml: page.rendered-with[${i}] names ${kind} "${id}", which doesn't exist`,
        }];
  });
};

/** Every Decision record a Project page features must exist. */
const featuredDecisionRecordsExist: ItemCheck = (item) => {
  if (item.kind !== 'project') return [];
  const featured = item.page?.bench.featured ?? [];
  return missingFeatured(item).map((n) => ({
    rule: 'missing-decision-record',
    message: `${STUB_FOLDERS.project}/${item.id}.yaml: page.bench.featured[${featured.indexOf(n)}] names Decision record ${n}, which ${item.repo} doesn't have`,
  }));
};

/** Every string an item shows, with the field it's in ("summary", "links.live"). The `repo` name itself isn't shown as a link. */
function shownText(value: unknown, at = ''): [string, string][] {
  if (typeof value === 'string') return [[at, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => shownText(v, `${at}[${i}]`));
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.entries(value).flatMap(([k, v]) => (at === '' && k === 'repo' ? [] : shownText(v, at ? `${at}.${k}` : k)));
  }
  return [];
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The first link in `text` into the repo (github.com/<owner>/<repo>, or anything under it), if any. */
export function linkIntoRepo(text: string, repo: string): string | undefined {
  const intoRepo = new RegExp(`(?:https?://)?(?:www\\.)?github\\.com/${escapeRegExp(repo)}(?![\\w.-])\\S*`, 'i');
  return text.match(intoRepo)?.[0];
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
          message: `${STUB_FOLDERS[item.kind]}/${item.id}.yaml: ${field} (from the stub or ${item.repo}'s ${MEILABS_FILE}) links into the private repo ${item.repo}`,
        }]
      : [],
  );
};

/** Every check run over each loaded item. Add new ones here. */
export const itemChecks: ItemCheck[] = [grewFromKnownPrototype, renderedWithKnownItems, featuredDecisionRecordsExist, privateRepoNotLinked];

export async function loadCatalog({ contentRoot, github }: LoadContext): Promise<LoadResult> {
  const errors: Finding[] = [];
  const catalog: Catalog = { projects: [], prototypes: [] };
  for (const kind of ITEM_KINDS) {
    for (const stub of await readStubs(contentRoot, kind, errors)) {
      const access = await resolveAccess(stub, github, errors);
      if (!access) continue;
      const fetched = await fetchMeilabsFile(stub, github, errors);
      if (!fetched) continue;
      const item = toItem(stub, access, fetched, errors);
      if (item?.kind === 'project' && item.page && !('decisions' in fetched) && !('decisions' in stub.fields)) {
        try {
          item.decisions = await readDecisionRecords(github, stub.repo);
        } catch (e) {
          if (!(e instanceof RepoUnreadableError)) throw e;
          errors.push(unreadable(stub, e, access.private));
          continue;
        }
      }
      if (item?.kind === 'project') {
        errors.push(...(await missingImages(contentRoot, item)), ...(await fixedColourSketch(contentRoot, item)));
        catalog.projects.push(item);
      }
      else if (item?.kind === 'prototype') catalog.prototypes.push(item);
    }
  }
  for (const item of [...catalog.projects, ...catalog.prototypes]) {
    for (const check of itemChecks) errors.push(...check(item, catalog));
  }
  return { catalog: { projects: newestFirst(catalog.projects), prototypes: newestFirst(catalog.prototypes) }, errors };
}

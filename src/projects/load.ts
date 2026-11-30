// Loads Projects and Prototypes: reads each stub, fetches its repo's meilabs
// file through the GitHub source, merges the stub over it and checks it.
// Problems come back as build rule findings, not exceptions, so the build
// rule (src/build-rules/projects.ts) can print all of them at once.
//
// Per stub, in order:
//   1. read the stub          stub-invalid
//   2. resolveAccess()        how the repo may be read (public only, for now;
//                             #32 adds `private: true` and the visibility check)
//   3. fetch the meilabs file missing-meilabs-file, repo-unreadable
//   4. merge, check fields    invalid-meilabs-file
// Then over the whole catalog:
//   5. cross refs             broken-ref (grew-from-prototype)
//   6. itemChecks             per-item checks (#32's leak guard goes here)
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { RepoUnreadableError, type GitHubSource } from '../github/index.ts';
import type { Finding } from '../build-rules/index.ts';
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

interface Stub {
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

/** Public repos only, for now. #32: read `private: true`, ask GitHub for the visibility, fail on a mismatch. */
async function resolveAccess(_stub: Stub, _github: GitHubSource, _errors: Finding[]): Promise<Access | null> {
  return { private: false };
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

function toItem(stub: Stub, access: Access, fetched: Record<string, unknown>, errors: Finding[]): Item | null {
  const merged = mergeStub(fetched, stub.fields);
  const schema = stub.kind === 'project' ? projectFields : prototypeFields;
  const parsed = schema.safeParse(merged);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.') || '(top)'}: ${i.message}`).join('; ');
    errors.push({ rule: 'invalid-meilabs-file', message: `${stub.file} (with ${stub.repo}/${MEILABS_FILE}): ${problems}` });
    return null;
  }
  return stub.kind === 'project'
    ? toProject(stub.id, stub.repo, access.private, parsed.data as never)
    : toPrototype(stub.id, stub.repo, access.private, parsed.data as never);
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

/** Every check run over each loaded item. Add new ones here (#32: the leak guard). */
export const itemChecks: ItemCheck[] = [grewFromKnownPrototype];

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
      if (item?.kind === 'project') catalog.projects.push(item);
      else if (item?.kind === 'prototype') catalog.prototypes.push(item);
    }
  }
  for (const item of [...catalog.projects, ...catalog.prototypes]) {
    for (const check of itemChecks) errors.push(...check(item, catalog));
  }
  return { catalog: { projects: newestFirst(catalog.projects), prototypes: newestFirst(catalog.prototypes) }, errors };
}

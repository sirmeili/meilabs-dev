// The Projects and Prototypes the pages show. Loaded once per build; the
// build rule (src/build-rules/projects.ts) has already failed the build if
// anything was wrong, so a problem here is a bug.
import { readBuildConfig } from '../config.ts';
import { createGitHubSource } from '../github/index.ts';
import { toHistory, type HistoryCommit } from '../history.ts';
import { loadCatalog } from './load.ts';
import type { Catalog, Item } from './model.ts';

let loaded: Promise<Catalog> | undefined;

export function getCatalog(): Promise<Catalog> {
  loaded ??= (async () => {
    const config = readBuildConfig();
    const { catalog, errors } = await loadCatalog({ contentRoot: config.contentRoot, github: createGitHubSource(config.github) });
    if (errors.length) throw new Error(`Projects and Prototypes didn't load:\n${errors.map((e) => `${e.rule}: ${e.message}`).join('\n')}`);
    return catalog;
  })();
  return loaded;
}

const visibilities = new Map<string, Promise<boolean>>();

/**
 * Which of `repos` ("owner/name") are private, lowercased: those a stub marks
 * `private: true`, and those GitHub says are private, stubbed or not. A repo
 * that can't be read throws; the build rules (src/build-rules/entries.ts)
 * have already failed the build on any Source whose repo can't be read.
 */
export async function privateRepos(repos: Iterable<string>): Promise<Set<string>> {
  const { projects, prototypes } = await getCatalog();
  const marked = new Set([...projects, ...prototypes].filter((i) => i.private).map((i) => i.repo.toLowerCase()));
  const github = createGitHubSource(readBuildConfig().github);
  const found = new Set<string>();
  for (const repo of new Set([...repos].map((r) => r.toLowerCase()))) {
    let isPrivate = visibilities.get(repo);
    if (!isPrivate) {
      isPrivate = marked.has(repo) ? Promise.resolve(true) : github.getVisibility(repo).then((v) => v === 'private');
      visibilities.set(repo, isPrivate);
    }
    if (await isPrivate) found.add(repo);
  }
  return found;
}

/** How many recent commits a Project or Prototype page shows. */
export const ITEM_HISTORY_COMMITS = 5;

/** Recent commits anywhere in an item's repo, newest first; none for a private repo. */
export async function itemCommits(item: Item): Promise<HistoryCommit[]> {
  if (item.private) return [];
  const github = createGitHubSource(readBuildConfig().github);
  return toHistory(await github.listCommits(item.repo, '', { limit: ITEM_HISTORY_COMMITS }));
}

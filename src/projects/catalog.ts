// The Projects and Prototypes the pages show. Loaded once per build; the
// build rule (src/build-rules/projects.ts) has already failed the build if
// anything was wrong, so a problem here is a bug.
import { readBuildConfig } from '../config.ts';
import { createGitHubSource } from '../github/index.ts';
import { loadCatalog } from './load.ts';
import type { Catalog } from './model.ts';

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

/** The private repos ("owner/name", lowercased) behind Projects and Prototypes. */
export async function privateRepos(): Promise<Set<string>> {
  const { projects, prototypes } = await getCatalog();
  return new Set([...projects, ...prototypes].filter((i) => i.private).map((i) => i.repo.toLowerCase()));
}

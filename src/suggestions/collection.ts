// The Suggestions the pages show, loaded once per build. The build rule
// (src/build-rules/suggestions.ts) prints the warnings and has already failed
// the build on an error, so one here is a bug.
import { readBuildConfig } from '../config.ts';
import { createGitHubSource } from '../github/index.ts';
import { loadSuggestions, type LoadedSuggestions } from './load.ts';
import type { Suggestion } from './model.ts';

let loaded: Promise<LoadedSuggestions> | undefined;

export function getSuggestions(): Promise<LoadedSuggestions> {
  loaded ??= (async () => {
    const config = readBuildConfig();
    const loadedSuggestions = await loadSuggestions({ contentRoot: config.contentRoot, github: createGitHubSource(config.github) });
    const { errors } = loadedSuggestions;
    if (errors.length) throw new Error(`Suggestions didn't load:\n${errors.map((e) => `${e.rule}: ${e.message}`).join('\n')}`);
    return loadedSuggestions;
  })();
  return loaded;
}

/** How many Next up Suggestions the Whatever's next bay shows. */
export const NEWEST_FEW = 3;

export async function nextUp(track?: string): Promise<Suggestion[]> {
  const { suggestions } = await getSuggestions();
  return suggestions.filter((s) => s.state === 'next-up' && (track === undefined || s.track === track));
}

export function suggestionAnchor(n: number): string {
  return `suggestion-${n}`;
}

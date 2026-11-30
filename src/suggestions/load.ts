// Loads Suggestions from this repo's issues through the GitHub source, and
// reports what the Owner should fix (as warnings: a triage slip never blocks
// a deploy).
import { SITE_REPO } from '../config.ts';
import { RepoUnreadableError, type GitHubSource } from '../github/index.ts';
import { readLearning } from '../learning/files.ts';
import type { Track } from '../learning/model.ts';
import { byRecency, KINDS, labelSlugs, SUGGESTION_LABEL, toSuggestion, type Suggestion } from './model.ts';

export interface SuggestionFinding {
  rule: string;
  message: string;
}

export interface LoadedSuggestions {
  /** Every shown Suggestion, newest first within its state. */
  suggestions: Suggestion[];
  /** Track slug -> title, and "track/area" -> Area title, for the cards. */
  tracks: Map<string, { title: string; areas: Map<string, string> }>;
  warnings: SuggestionFinding[];
}

export const SITE_REPO_NAME = `${SITE_REPO.owner}/${SITE_REPO.repo}`;

/**
 * Which `area:` slugs are valid, per Track slug. An Area in the Track's
 * areas.yaml counts.
 *
 * Hook for the Landscape ticket (#37): Region slugs from a Track's
 * LANDSCAPE.md also count. Add them to the Track's set here.
 */
export async function validAreaSlugs(_contentRoot: string, tracks: Track[]): Promise<Map<string, Set<string>>> {
  return new Map(tracks.map((t) => [t.slug, new Set(t.areas.map((a) => a.slug))]));
}

export async function loadSuggestions({ contentRoot, github }: { contentRoot: string; github: GitHubSource }): Promise<LoadedSuggestions> {
  const { tracks } = await readLearning(contentRoot);
  const trackInfo = new Map(tracks.map((t) => [t.slug, { title: t.title, areas: new Map(t.areas.map((a) => [a.slug, a.title])) }]));
  const warnings: SuggestionFinding[] = [];

  let issues;
  try {
    issues = await github.listIssues(SITE_REPO_NAME, { label: SUGGESTION_LABEL });
  } catch (e) {
    if (!(e instanceof RepoUnreadableError)) throw e;
    warnings.push({ rule: 'suggestions-unreadable', message: `no Suggestions shown: ${e.message}` });
    return { suggestions: [], tracks: trackInfo, warnings };
  }

  const areaSlugs = await validAreaSlugs(contentRoot, tracks);
  const anyArea = new Set([...areaSlugs.values()].flatMap((s) => [...s]));
  const suggestions: Suggestion[] = [];
  for (const issue of issues) {
    const suggestion = toSuggestion(issue, SITE_REPO.owner);
    if (!suggestion) continue;
    suggestions.push(suggestion);
    const where = `Suggestion #${issue.number} (${issue.url})`;

    if (suggestion.state === 'done' && !suggestion.became) {
      warnings.push({ rule: 'suggestion-closing-comment-missing', message: `${where} is closed as completed, but has no closing comment by ${SITE_REPO.owner} starting "Became: <url>"; shown without a link` });
    }
    if (suggestion.state === 'declined' && !suggestion.reason) {
      warnings.push({ rule: 'suggestion-closing-comment-missing', message: `${where} is closed as not planned, but has no closing comment by ${SITE_REPO.owner} starting "Reason: <text>"; shown without a reason` });
    }

    for (const kind of labelSlugs(issue.labels, 'kind')) {
      if (!(kind in KINDS)) warnings.push({ rule: 'unknown-suggestion-label', message: `${where} has label "kind:${kind}"; kinds are ${Object.keys(KINDS).join(', ')}` });
    }
    const trackSlugs = labelSlugs(issue.labels, 'track');
    for (const track of trackSlugs) {
      if (!trackInfo.has(track)) warnings.push({ rule: 'unknown-suggestion-label', message: `${where} has label "track:${track}", which isn't a Track` });
    }
    for (const area of labelSlugs(issue.labels, 'area')) {
      const known = trackSlugs.length ? trackSlugs.some((t) => areaSlugs.get(t)?.has(area)) : anyArea.has(area);
      if (!known) {
        const inTrack = trackSlugs.length ? ` in Track ${trackSlugs.join(', ')}` : '';
        warnings.push({ rule: 'unknown-suggestion-label', message: `${where} has label "area:${area}", which isn't an Area${inTrack}` });
      }
    }
  }
  return { suggestions: suggestions.sort(byRecency), tracks: trackInfo, warnings };
}

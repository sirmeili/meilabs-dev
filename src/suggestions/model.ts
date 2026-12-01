// Suggestions: GitHub issues labelled `suggestion`, turned into what the site
// shows. Pure functions only; src/suggestions/load.ts fetches the issues.
//
// States (see GLOSSARY.md):
//   Untriaged  open with `needs-triage`              never shown
//   Next up    open with `next-up`                   shown
//   Done       closed as completed                   "Became: <url>" from the Owner's closing comment
//   Declined   closed as not planned                 "Reason: <text>" from the Owner's closing comment
//              or as a duplicate (unless the Owner's closing comment says "Became:", then Done)
//   Spam       has `spam`                            never shown
// Pull requests never reach here (the GitHub source drops them); an issue
// that also has a `wayfinder:*` label is skipped.
import type { Issue } from '../github/index.ts';

export const SUGGESTION_LABEL = 'suggestion';

export type SuggestionState = 'next-up' | 'done' | 'declined';

export type Credit = { by: 'visitor'; login: string } | { by: 'advisor' } | { by: 'anonymous' };

export interface Suggestion {
  number: number;
  title: string;
  state: SuggestionState;
  credit: Credit;
  /** Slugs from the `kind:`, `track:` and `area:` labels (first of each). */
  kind?: string;
  track?: string;
  area?: string;
  /** Done: the URL from the Owner's "Became:" comment. */
  became?: string;
  /** Declined: the text from the Owner's "Reason:" comment. */
  reason?: string;
  url: string;
  createdAt: string;
  closedAt: string | null;
}

/** What `kind:<slug>` labels may say, and how a card names each. */
export const KINDS: Record<string, string> = {
  area: 'Area to learn',
  course: 'Course',
  skill: 'Skill',
  plugin: 'Plugin',
  prototype: 'Prototype idea',
};

/** The Suggestion form, which each card links to. */
export function suggestionFormUrl(repo: string): string {
  return `https://github.com/${repo}/issues/new?template=suggestion.yml`;
}

/** The slug of the first `<prefix>:<slug>` label, if any. */
export function labelSlug(labels: string[], prefix: string): string | undefined {
  return labelSlugs(labels, prefix)[0];
}

export function labelSlugs(labels: string[], prefix: string): string[] {
  return labels.filter((l) => l.startsWith(`${prefix}:`)).map((l) => l.slice(prefix.length + 1).trim());
}

function stateOf(issue: Issue, owner: string): SuggestionState | null {
  const has = (label: string) => issue.labels.includes(label);
  if (has('spam')) return null;
  if (issue.state === 'open') return has('next-up') && !has('needs-triage') ? 'next-up' : null;
  if (issue.stateReason === 'not_planned') return 'declined';
  if (issue.stateReason === 'duplicate') return ownerClosingComment(issue, owner, 'Became:') ? 'done' : 'declined';
  return 'done';
}

/** Whether the issue form's Credit box ("Show my GitHub username…") was ticked. */
export function creditTicked(body: string): boolean {
  const section = /^###\s+Credit\s*$([\s\S]*?)(?=^###\s|(?![\s\S]))/m.exec(body);
  return !!section && /^\s*[-*]\s+\[[xX]\]/m.test(section[1]);
}

function creditOf(issue: Issue): Credit {
  if (issue.labels.includes('suggested-by:agent')) return { by: 'advisor' };
  if (creditTicked(issue.body)) return { by: 'visitor', login: issue.author };
  return { by: 'anonymous' };
}

/** The text after `prefix` in the newest comment by `owner` that starts with it. */
export function ownerClosingComment(issue: Issue, owner: string, prefix: 'Became:' | 'Reason:'): string | undefined {
  const found = issue.comments
    .filter((c) => c.author.toLowerCase() === owner.toLowerCase() && c.body.trimStart().startsWith(prefix))
    .at(-1);
  if (!found) return undefined;
  const rest = found.body.trimStart().slice(prefix.length).trim();
  return rest || undefined;
}

export function stripFormPrefix(title: string): string {
  return title.replace(/^\s*Suggestion:\s*/i, '').trim() || title.trim();
}

/** The Suggestion an issue shows as, or null when it isn't shown. */
export function toSuggestion(issue: Issue, owner: string): Suggestion | null {
  if (!issue.labels.includes(SUGGESTION_LABEL)) return null;
  if (issue.labels.some((l) => l.startsWith('wayfinder:'))) return null;
  const state = stateOf(issue, owner);
  if (!state) return null;
  const suggestion: Suggestion = {
    number: issue.number,
    title: stripFormPrefix(issue.title),
    state,
    credit: creditOf(issue),
    kind: labelSlug(issue.labels, 'kind'),
    track: labelSlug(issue.labels, 'track'),
    area: labelSlug(issue.labels, 'area'),
    url: issue.url,
    createdAt: issue.createdAt,
    closedAt: issue.closedAt,
  };
  if (state === 'done') {
    const became = ownerClosingComment(issue, owner, 'Became:');
    suggestion.became = became?.split(/\s/)[0];
  }
  if (state === 'declined') suggestion.reason = ownerClosingComment(issue, owner, 'Reason:')?.replace(/\s+/g, ' ');
  return suggestion;
}

/** Next up newest first; Done and Declined most recently closed first. */
export function byRecency(a: Suggestion, b: Suggestion): number {
  const when = (s: Suggestion) => (s.state === 'next-up' ? s.createdAt : s.closedAt ?? s.createdAt);
  return when(b).localeCompare(when(a)) || b.number - a.number;
}

/** "Suggested by @x", "Suggested by the Advisor" or "Suggested by a visitor". */
export function creditLine(credit: Credit): string {
  if (credit.by === 'visitor') return `Suggested by @${credit.login}`;
  if (credit.by === 'advisor') return 'Suggested by the Advisor';
  return 'Suggested by a visitor';
}

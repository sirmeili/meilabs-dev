// Decision records (#68): hard-to-reverse choices a Project wrote down. A repo
// following RollCall's convention keeps them as `docs/adr/NNNN-*.md`; each
// one's number comes from its file name and its title from its first heading.
// A repo without that folder can write them in its meilabs file's
// `decisions:` (./model.ts), which wins.
import type { GitHubSource } from '../github/index.ts';
import { repoUrl, type DecisionRecord, type Project, type Stat } from './model.ts';

/** Where a repo keeps its Decision records. */
export const ADR_FOLDER = 'docs/adr';

/** How many are listed when the Stub doesn't name its featured ones. */
const NEWEST_SHOWN = 4;

const RECORD_FILE = /^(\d{4})-.+\.md$/;

/** The repo's Decision records, lowest number first; [] without the folder. Throws RepoUnreadableError for an unreadable repo. */
export async function readDecisionRecords(github: GitHubSource, repo: string): Promise<DecisionRecord[]> {
  const records: DecisionRecord[] = [];
  for (const name of await github.listFiles(repo, ADR_FOLDER)) {
    const number = RECORD_FILE.exec(name)?.[1];
    if (!number) continue;
    const path = `${ADR_FOLDER}/${name}`;
    const source = (await github.readFile(repo, path)) ?? '';
    records.push({ number: Number(number), title: firstHeading(source) ?? titleFromName(name), path });
  }
  return records.sort((a, b) => a.number - b.number);
}

function firstHeading(markdown: string): string | undefined {
  return /^#{1,6}[ \t]+(.+?)[ \t#]*$/m.exec(markdown)?.[1];
}

/** "0003-no-deletes.md" → "no deletes", for a record with no heading. */
const titleFromName = (name: string) => name.slice('0000-'.length, -'.md'.length).replace(/-/g, ' ');

/** The featured numbers that have no record, each with its place in the Stub's list. */
export function missingFeatured(project: Project): { index: number; number: number }[] {
  const featured = project.page?.bench.featured ?? [];
  return featured.flatMap((number, index) => (project.decisions.some((r) => r.number === number) ? [] : [{ index, number }]));
}

/**
 * Bench notes' stats: the written ones, then how many Decision records the
 * Project has, when they're read from its ADR folder. A written `decisions:`
 * list may be a selection, so it isn't counted.
 */
export function benchStats(project: Project): Stat[] {
  const count = project.decisionsWritten ? 0 : project.decisions.length;
  if (count === 0) return project.stats;
  return [...project.stats, { value: String(count), label: count === 1 ? 'decision record' : 'decision records' }];
}

/** The records Bench notes list: the featured ones in the Stub's order, else the newest four. */
export function shownDecisionRecords(project: Project): DecisionRecord[] {
  const featured = project.page?.bench.featured;
  if (featured) return featured.flatMap((n) => project.decisions.filter((r) => r.number === n));
  return [...project.decisions].sort((a, b) => b.number - a.number).slice(0, NEWEST_SHOWN);
}

/** A record's number as its file name has it: "0003". */
export const recordNumber = (record: DecisionRecord) => String(record.number).padStart(4, '0');

/** A link to the record's file, on a public repo only. */
export function decisionRecordUrl(project: Project, record: DecisionRecord): string | undefined {
  if (project.private || !record.path) return undefined;
  return `${repoUrl(project.repo)}/blob/HEAD/${record.path}`;
}

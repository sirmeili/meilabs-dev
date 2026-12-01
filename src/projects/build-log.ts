// A Project's Build log (#69): its Milestones and other Roadmap items, each
// Built, In progress or Planned.
//
// From the meilabs file (or the Stub over it):
// - `build-log`, when written, is the whole log, as written.
// - Else `history` rows come first, then the Roadmap: the sub-issues of issue
//   `roadmap`, in order. Sub-issues whose titles start with a Milestone code
//   ("M10 Print queue") make one row per code, where the code first appears,
//   named from `milestones` or else shown by code alone. Every other
//   sub-issue is a row of its own, named by its title.
// - A row is Built when all its items are closed, In progress when some are
//   (an open item counts when some of its own sub-issues are closed), and
//   Planned when none are.
// - Milestones and In progress items always show, and so do the next three
//   Planned items; later Planned items fold under "More planned", and Built
//   items under "More built".
// - Roadmap rows link to their issues (a Milestone to its first) on public
//   repos only.
//
// No `roadmap`, `history` or `build-log`: no Build log.
import type { GitHubSource, SubIssue } from '../github/types.ts';
import type { PartState } from './page.ts';
import type { Project } from './model.ts';

export interface BuildLogRow {
  /** The Milestone's code; none for an item that isn't in a Milestone. */
  code?: string;
  /** The Milestone's name, or the item's title; none for a Milestone with no name. */
  name?: string;
  state: PartState;
  /** The row's issue; only on a public repo's Roadmap rows. */
  url?: string;
}

export interface BuildLog {
  shown: BuildLogRow[];
  morePlanned: BuildLogRow[];
  moreBuilt: BuildLogRow[];
}

/** How many Planned items show before the rest fold away. */
export const PLANNED_SHOWN = 3;

const CODE_PREFIX = /^(M\d+[A-Za-z]?) /;

export async function projectBuildLog(project: Project, github: GitHubSource): Promise<BuildLog | undefined> {
  if (project.buildLog) return { shown: project.buildLog.map(writtenRow), morePlanned: [], moreBuilt: [] };
  if (!project.roadmap && project.history.length === 0) return undefined;

  const items = project.roadmap ? await github.listSubIssues(project.repo, project.roadmap) : [];
  const log: BuildLog = { shown: project.history.map(writtenRow), morePlanned: [], moreBuilt: [] };
  let plannedShown = 0;
  for (const row of roadmapRows(project, items)) {
    if (row.code || row.state === 'In progress') log.shown.push(row);
    else if (row.state === 'Built') log.moreBuilt.push(row);
    else if (plannedShown < PLANNED_SHOWN) {
      plannedShown++;
      log.shown.push(row);
    } else log.morePlanned.push(row);
  }
  return log.shown.length + log.morePlanned.length + log.moreBuilt.length > 0 ? log : undefined;
}

/** The first Milestone in progress, in log order. */
export function milestoneInProgress(log: BuildLog | undefined): BuildLogRow | undefined {
  return log?.shown.find((row) => row.code && row.state === 'In progress');
}

const writtenRow = (r: { code?: string; name?: string; status: PartState }): BuildLogRow => ({ code: r.code, name: r.name, state: r.status });

/** One row per Milestone code, where it first appears, and one per other item, in Roadmap order. */
function roadmapRows(project: Project, items: SubIssue[]): BuildLogRow[] {
  const groups: { code?: string; items: SubIssue[] }[] = [];
  const byCode = new Map<string, SubIssue[]>();
  for (const item of items) {
    const code = CODE_PREFIX.exec(item.title)?.[1];
    const group = code ? byCode.get(code) : undefined;
    if (group) group.push(item);
    else {
      groups.push({ code, items: [item] });
      if (code) byCode.set(code, groups.at(-1)!.items);
    }
  }
  return groups.map(({ code, items: grouped }) => ({
    code,
    name: code ? project.milestones[code] : grouped[0].title,
    state: stateOf(grouped),
    url: project.private ? undefined : grouped[0].url,
  }));
}

function stateOf(items: SubIssue[]): PartState {
  if (items.every((i) => i.state === 'closed')) return 'Built';
  if (items.some((i) => i.state === 'closed' || i.subIssues.completed > 0)) return 'In progress';
  return 'Planned';
}

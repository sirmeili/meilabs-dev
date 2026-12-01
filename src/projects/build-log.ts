// A Project's Build log (#69): its Milestones and other Roadmap items, each
// Built, In progress or Planned.
//
// From the meilabs file (or the Stub over it):
// - `build-log`, when written, is the whole log, as written.
// - Else `history` rows come first, then the Roadmap: the sub-issues of issue
//   `roadmap`, in order, read when the catalog loads (./load.ts). Sub-issues
//   whose titles start with a Milestone code ("M10 Print queue") make one row
//   per code, where the code first appears, named from `milestones` or else
//   shown by code alone. Every other sub-issue is a row of its own, named by
//   its title.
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
import type { SubIssue } from '../github/types.ts';
import type { PartState } from './page.ts';
import { titleMilestoneCode, type Project, type WrittenLogRow } from './model.ts';

export interface BuildLogRow extends WrittenLogRow {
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

/** The Project's Build log; undefined when there's nothing to log. */
export function projectBuildLog(project: Project): BuildLog | undefined {
  if (project.buildLog) return { shown: [...project.buildLog], morePlanned: [], moreBuilt: [] };

  const log: BuildLog = { shown: [...project.history], morePlanned: [], moreBuilt: [] };
  let plannedShown = 0;
  for (const row of roadmapRows(project)) {
    if (row.code || row.state === 'In progress') log.shown.push(row);
    else if (row.state === 'Built') log.moreBuilt.push(row);
    else if (plannedShown < PLANNED_SHOWN) {
      plannedShown++;
      log.shown.push(row);
    } else log.morePlanned.push(row);
  }
  return log.shown.length + log.morePlanned.length + log.moreBuilt.length > 0 ? log : undefined;
}

/** The Roadmap's first Milestone in progress, in Roadmap order: never a `history` or written `build-log` row. */
export function roadmapMilestoneInProgress(project: Project): BuildLogRow | undefined {
  return roadmapRows(project).find((row) => row.code && row.state === 'In progress');
}

/** One row per Milestone code, where it first appears, and one per other item, in Roadmap order. */
function roadmapRows(project: Project): BuildLogRow[] {
  const groups: { code?: string; items: SubIssue[] }[] = [];
  const byCode = new Map<string, SubIssue[]>();
  for (const item of project.roadmapItems) {
    const code = titleMilestoneCode(item.title);
    const group = code ? byCode.get(code) : undefined;
    if (group) group.push(item);
    else {
      const items = [item];
      groups.push({ code, items });
      if (code) byCode.set(code, items);
    }
  }
  return groups.map(({ code, items }) => ({
    code,
    name: code ? project.milestones[code] : items[0].title,
    state: stateOf(items),
    url: project.private ? undefined : items[0].url,
  }));
}

function stateOf(items: SubIssue[]): PartState {
  if (items.every((i) => i.state === 'closed')) return 'Built';
  if (items.some((i) => i.state === 'closed' || i.subIssues.completed > 0)) return 'In progress';
  return 'Planned';
}

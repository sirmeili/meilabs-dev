// A Project's Build log (#69, #75): its Milestones and other Roadmap items,
// each Built, In progress or Planned. Milestones are the GitHub milestones in
// its repo (docs/adr/0001); the Roadmap issue gives their order.
//
// From the meilabs file (or the Stub over it):
// - `build-log`, when written, is the whole log, as written.
// - Else, in three parts:
//   1. The history: closed milestones with no Roadmap items, in creation
//      order (milestone number). `history`, when written (even as []), replaces
//      this part.
//   2. The Roadmap: the sub-issues of issue `roadmap`, in order, read when the
//      catalog loads (./load.ts). A milestone is one row, where its first item
//      sits; an item in no milestone is a row of its own, named by its title.
//   3. Open milestones with no Roadmap items.
// - A milestone's title gives its code and name ("M10 Print requests" is M10,
//   "Print requests"; a title without a code is a name alone). It's Built
//   when it's closed or all its issues are, In progress when some are, and
//   Planned when none are; its issues are all those in it, on the Roadmap or
//   not. An item in no milestone is Built when it's closed, In progress when
//   some of its own sub-issues are, and Planned otherwise.
// - Milestones, history and In progress items always show, and so do the next
//   three Planned items; later Planned items fold under "More planned", and
//   Built items under "More built".
// - On public repos, milestone rows link to their GitHub milestone pages and
//   other Roadmap rows to their issues.
// - The heading counts the Built milestone rows of all of them (#60). A
//   worked-out milestone row is a milestone, with a code or not; a written
//   row (history or build-log) is one when it has a code.
// - The hero badge's Milestone is the first milestone row on the Roadmap
//   that's In progress: never a history row, a milestone off the Roadmap, or a
//   row of a written `build-log`.
//
// No milestones, `roadmap`, `history` or `build-log`: no Build log.
import type { Milestone, SubIssue } from '../github/types.ts';
import type { PartState } from './page.ts';
import { milestoneTitle, type Project, type WrittenLogRow } from './model.ts';

/**
 * A Build log row, with its milestone page or issue on a public repo's
 * worked-out rows, and whether it's a milestone's.
 */
export type BuildLogRow = WrittenLogRow & { url?: string; milestone: boolean };

export interface BuildLog {
  shown: BuildLogRow[];
  morePlanned: BuildLogRow[];
  moreBuilt: BuildLogRow[];
  /** The first milestone row on the Roadmap that's In progress, for the hero badge. */
  milestoneInProgress?: BuildLogRow;
}

/** How many of a Build log's milestone rows are Built, of how many. */
export function milestoneCount(log: BuildLog): { built: number; total: number } {
  const milestones = [...log.shown, ...log.morePlanned, ...log.moreBuilt].filter((row) => row.milestone);
  return { built: milestones.filter((row) => row.state === 'Built').length, total: milestones.length };
}

/** A written row: a milestone's when it has a code. */
const writtenRow = (row: WrittenLogRow): BuildLogRow => ({ ...row, milestone: row.code !== undefined });

/** How many Planned items show before the rest fold away. */
export const PLANNED_SHOWN = 3;

/** A row of the Roadmap part: a milestone's, or an item's in no milestone. */
interface RoadmapRow {
  row: BuildLogRow;
  isMilestone: boolean;
}

/** The Project's Build log; undefined when there's nothing to log. */
export function projectBuildLog(project: Project): BuildLog | undefined {
  if (project.buildLog) return { shown: project.buildLog.map(writtenRow), morePlanned: [], moreBuilt: [] };

  const { roadmap, onRoadmap } = roadmapRows(project);
  const log: BuildLog = {
    shown: project.history ? project.history.map(writtenRow) : milestonesOffRoadmap(project, 'closed', onRoadmap),
    morePlanned: [],
    moreBuilt: [],
    milestoneInProgress: roadmap.find((r) => r.isMilestone && r.row.state === 'In progress')?.row,
  };
  let plannedShown = 0;
  for (const { row, isMilestone } of roadmap) {
    if (isMilestone || row.state === 'In progress') log.shown.push(row);
    else if (row.state === 'Built') log.moreBuilt.push(row);
    else if (plannedShown < PLANNED_SHOWN) {
      plannedShown++;
      log.shown.push(row);
    } else log.morePlanned.push(row);
  }
  log.shown.push(...milestonesOffRoadmap(project, 'open', onRoadmap));
  return log.shown.length + log.morePlanned.length + log.moreBuilt.length > 0 ? log : undefined;
}

/** The Roadmap's rows, and the numbers of the milestones they include. */
function roadmapRows(project: Project): { roadmap: RoadmapRow[]; onRoadmap: Set<number> } {
  const byNumber = new Map(project.milestones.map((m) => [m.number, m]));
  const onRoadmap = new Set<number>();
  const roadmap: RoadmapRow[] = [];
  for (const item of project.roadmapItems) {
    const milestone = item.milestone === null ? undefined : byNumber.get(item.milestone);
    if (!milestone) roadmap.push({ row: itemRow(project, item), isMilestone: false });
    else if (!onRoadmap.has(milestone.number)) {
      onRoadmap.add(milestone.number);
      roadmap.push({ row: milestoneRow(project, milestone), isMilestone: true });
    }
  }
  return { roadmap, onRoadmap };
}

/** The rows of the milestones in a state that have no Roadmap items, lowest number first. */
function milestonesOffRoadmap(project: Project, state: Milestone['state'], onRoadmap: Set<number>): BuildLogRow[] {
  return project.milestones.filter((m) => m.state === state && !onRoadmap.has(m.number)).map((m) => milestoneRow(project, m));
}

function milestoneRow(project: Project, m: Milestone): BuildLogRow {
  return { ...milestoneTitle(m.title), state: milestoneState(m), url: publicUrl(project, m.url), milestone: true };
}

function itemRow(project: Project, item: SubIssue): BuildLogRow {
  return { name: item.title, state: itemState(item), url: publicUrl(project, item.url), milestone: false };
}

/** A link into the Project's repo; none for a private one. */
function publicUrl(project: Project, url: string): string | undefined {
  return project.private ? undefined : url;
}

function milestoneState(m: Milestone): PartState {
  if (m.state === 'closed' || (m.openIssues === 0 && m.closedIssues > 0)) return 'Built';
  return m.closedIssues > 0 ? 'In progress' : 'Planned';
}

function itemState(item: SubIssue): PartState {
  if (item.state === 'closed') return 'Built';
  return item.subIssues.completed > 0 ? 'In progress' : 'Planned';
}

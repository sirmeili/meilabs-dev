// A Project's Build log (#69, #75): its Milestones and other Roadmap items,
// each Built, In progress or Planned. Milestones are the GitHub milestones in
// its repo (docs/adr/0001); the Roadmap issue gives their order.
//
// From the meilabs file (or the Stub over it):
// - `build-log`, when written, is the whole log, as written.
// - Else, in three parts:
//   1. The history: closed milestones with no Roadmap items, in creation
//      order (milestone number). `history`, when written, replaces this part.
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
//
// No milestones, `roadmap`, `history` or `build-log`: no Build log.
import type { Milestone, SubIssue } from '../github/types.ts';
import type { PartState } from './page.ts';
import { milestoneTitle, type Project, type WrittenLogRow } from './model.ts';

export interface BuildLogRow extends WrittenLogRow {
  /** The row's milestone page or issue; only on a public repo's worked-out rows. */
  url?: string;
}

export interface BuildLog {
  shown: BuildLogRow[];
  morePlanned: BuildLogRow[];
  moreBuilt: BuildLogRow[];
}

/** How many Planned items show before the rest fold away. */
export const PLANNED_SHOWN = 3;

/** A worked-out row, and whether it's a milestone's. */
type Derived = BuildLogRow & { milestone: boolean };

/** The Project's Build log; undefined when there's nothing to log. */
export function projectBuildLog(project: Project): BuildLog | undefined {
  if (project.buildLog) return { shown: [...project.buildLog], morePlanned: [], moreBuilt: [] };

  const { history, roadmap, later } = derivedRows(project);
  const log: BuildLog = { shown: project.history.length > 0 ? [...project.history] : history, morePlanned: [], moreBuilt: [] };
  let plannedShown = 0;
  for (const row of roadmap) {
    const { milestone: _, ...shownRow } = row;
    if (row.milestone || row.state === 'In progress') log.shown.push(shownRow);
    else if (row.state === 'Built') log.moreBuilt.push(shownRow);
    else if (plannedShown < PLANNED_SHOWN) {
      plannedShown++;
      log.shown.push(shownRow);
    } else log.morePlanned.push(shownRow);
  }
  log.shown.push(...later.map(({ milestone: _, ...row }) => row));
  return log.shown.length + log.morePlanned.length + log.moreBuilt.length > 0 ? log : undefined;
}

/** The first GitHub milestone In progress, in Build log order: never a `history` or written `build-log` row. */
export function roadmapMilestoneInProgress(project: Project): BuildLogRow | undefined {
  if (project.buildLog) return undefined;
  const { roadmap, later } = derivedRows(project);
  return [...roadmap, ...later].find((row) => row.milestone && row.state === 'In progress');
}

/** The three worked-out parts: closed milestones off the Roadmap, the Roadmap's rows, and open milestones off it. */
function derivedRows(project: Project): { history: Derived[]; roadmap: Derived[]; later: Derived[] } {
  const byNumber = new Map(project.milestones.map((m) => [m.number, m]));
  const onRoadmap = new Set<number>();
  const roadmap: Derived[] = [];
  for (const item of project.roadmapItems) {
    const milestone = item.milestone === null ? undefined : byNumber.get(item.milestone);
    if (!milestone) roadmap.push(itemRow(project, item));
    else if (!onRoadmap.has(milestone.number)) {
      onRoadmap.add(milestone.number);
      roadmap.push(milestoneRow(project, milestone));
    }
  }
  const offRoadmap = (state: Milestone['state']) =>
    project.milestones.filter((m) => m.state === state && !onRoadmap.has(m.number)).map((m) => milestoneRow(project, m));
  return { history: offRoadmap('closed'), roadmap, later: offRoadmap('open') };
}

function milestoneRow(project: Project, m: Milestone): Derived {
  return { ...milestoneTitle(m.title), state: milestoneState(m), url: project.private ? undefined : m.url, milestone: true };
}

function itemRow(project: Project, item: SubIssue): Derived {
  return { name: item.title, state: itemState(item), url: project.private ? undefined : item.url, milestone: false };
}

function milestoneState(m: Milestone): PartState {
  if (m.state === 'closed' || (m.openIssues === 0 && m.closedIssues > 0)) return 'Built';
  return m.closedIssues > 0 ? 'In progress' : 'Planned';
}

function itemState(item: SubIssue): PartState {
  if (item.state === 'closed') return 'Built';
  return item.subIssues.completed > 0 ? 'In progress' : 'Planned';
}

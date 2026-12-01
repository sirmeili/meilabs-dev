// Facts a Project page works out from the Project's repo (#67): its
// languages, its latest release and how many it has, when it started, and
// its Build log (#69, ./build-log.ts).
// Written values (the meilabs file, or the Stub over it) win over derived
// ones, field by field.
//
// Read once per Project page at build time. The build rules have already
// failed the build on any Project whose repo can't be read, so a failure here
// is a bug.
import { readBuildConfig } from '../config.ts';
import { createGitHubSource } from '../github/index.ts';
import type { GitHubSource } from '../github/types.ts';
import { milestoneInProgress, projectBuildLog, type BuildLog } from './build-log.ts';
import type { Project } from './model.ts';

export interface ProjectRelease {
  tag: string;
  /** Where the release is on GitHub; never set for a private repo, nor for a written release. */
  url?: string;
  /** How many releases the repo has; not known for a written release. */
  count?: number;
}

export interface ProjectFacts {
  /** Most code first; [] when nothing is written and GitHub reports none. */
  languages: string[];
  /** The latest release, if there is one. */
  release?: ProjectRelease;
  /** The written `started`, else the day of the repo's first commit. */
  started?: Date;
  /** Absent when there's nothing to log. */
  buildLog?: BuildLog;
}

export async function projectFacts(project: Project): Promise<ProjectFacts> {
  const github = createGitHubSource(readBuildConfig().github);
  const [languages, release, started, buildLog] = await Promise.all([
    project.languages ?? github.listLanguages(project.repo),
    project.release ? { tag: project.release } : latestRelease(project, github),
    project.started ?? github.firstCommitDate(project.repo).then((d) => (d ? new Date(d) : undefined)),
    projectBuildLog(project, github),
  ]);
  return { languages, release, started, buildLog };
}

async function latestRelease(project: Project, github: GitHubSource): Promise<ProjectRelease | undefined> {
  const releases = await github.listReleases(project.repo);
  const [latest] = releases;
  if (!latest) return undefined;
  return { tag: latest.tag, url: project.private ? undefined : latest.url, count: releases.length };
}

/**
 * The hero's status badge: the latest release ("v0.3.0 released"), else the
 * Build log's first Milestone in progress ("M10 in progress"), else the
 * Project's status ("Active").
 */
export function heroBadge(project: Project, facts: ProjectFacts): string {
  if (facts.release) return `${facts.release.tag} released`;
  const milestone = milestoneInProgress(facts.buildLog);
  if (milestone) return `${milestone.code} in progress`;
  return project.status[0].toUpperCase() + project.status.slice(1);
}

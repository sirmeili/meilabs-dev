// Build rules for Entries (entries/YYYY-MM-DD-<slug>.md under the content root).
// They read the files themselves: Astro's content sync only checks the shape.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { isoDay, parseEntryFilename } from '../entries/files.ts';
import { parseAboutRef, parseSource, type Source } from '../entries/model.ts';
import { courseSlugs } from '../courses/files.ts';
import { readLearning } from '../learning/files.ts';
import { learningRefs } from '../learning/model.ts';
import { RepoUnreadableError, type GitHubSource } from '../github/index.ts';
import { findSkills } from '../skills/discover.ts';
import { stubIds } from '../projects/load.ts';
import type { BuildRule, Finding } from './index.ts';

interface EntryFile {
  name: string;
  data: Record<string, unknown>;
}

async function readEntryFiles(contentRoot: string): Promise<EntryFile[]> {
  const dir = path.join(contentRoot, 'entries');
  const names = await readdir(dir).catch(() => [] as string[]);
  const files: EntryFile[] = [];
  for (const name of names.filter((n) => n.endsWith('.md')).sort()) {
    const text = await readFile(path.join(dir, name), 'utf8');
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
    const data = parseYaml(front) as unknown;
    files.push({ name, data: data && typeof data === 'object' ? (data as Record<string, unknown>) : {} });
  }
  return files;
}

/**
 * The items a ref can name, by type. Types missing here have no items yet, so
 * any ref to one is broken. Learning adds `track`, `area` and `record` (Sources
 * only).
 */
async function knownAboutItems(contentRoot: string, github: GitHubSource): Promise<Record<string, Set<string>>> {
  return {
    course: await courseSlugs(contentRoot),
    ...learningRefs((await readLearning(contentRoot)).tracks),
    skill: new Set((await findSkills({ contentRoot, github })).map((s) => s.id)),
    project: new Set(await stubIds(contentRoot, 'project')),
    prototype: new Set(await stubIds(contentRoot, 'prototype')),
  };
}

/** Whether a well-formed Source names something that exists (commits and issues are format-checked only). */
function sourceExists(source: Source, known: Record<string, Set<string>>): boolean {
  switch (source.kind) {
    case 'course':
      return !!known.course?.has(source.slug);
    case 'record':
      return !!known.record?.has(`${source.track}/${source.id}`);
    case 'skill':
      return !!known.skill?.has(source.id);
    default:
      return true;
  }
}

/** Why a repo can't be read, or undefined when it can. */
async function repoUnreadable(github: GitHubSource, repo: string): Promise<string | undefined> {
  try {
    await github.getVisibility(repo);
    return undefined;
  } catch (e) {
    if (!(e instanceof RepoUnreadableError)) throw e;
    return e.message;
  }
}

/** "project: widget", how a ref reads in a message. */
function showRef(ref: unknown): string {
  if (ref && typeof ref === 'object') {
    return Object.entries(ref).map(([k, v]) => `${k}: ${String(v)}`).join(', ') || '{}';
  }
  return String(ref);
}

export const entryRules: BuildRule = async ({ contentRoot, github }) => {
  const errors: Finding[] = [];
  const known = await knownAboutItems(contentRoot, github);
  for (const { name, data } of await readEntryFiles(contentRoot)) {
    const file = `entries/${name}`;
    const about = Array.isArray(data.about) ? data.about : [];
    for (const ref of about) {
      const parsed = parseAboutRef(ref);
      if (!parsed || !known[parsed.type]?.has(parsed.id)) {
        errors.push({ rule: 'broken-ref', message: `${file} is about "${showRef(ref)}", which doesn't exist` });
      }
    }
    const sources = Array.isArray(data.sources) ? data.sources : [];
    for (const source of sources) {
      const parsed = parseSource(source);
      if (!parsed) {
        errors.push({
          rule: 'broken-ref',
          message: `${file} has a Source "${showRef(source)}" that isn't a url (with a title), commit, issue, course, skill or record`,
        });
      } else if (!sourceExists(parsed, known)) {
        errors.push({ rule: 'broken-ref', message: `${file} has a Source "${showRef(source)}", which doesn't exist` });
      }
      if (parsed?.kind === 'commit') {
        // "Based on" hides commits in private repos, so it must know each repo's visibility.
        const unreadable = await repoUnreadable(github, parsed.repo);
        if (unreadable) {
          errors.push({
            rule: 'source-repo-unreadable',
            message: `${file} has a Source "${showRef(source)}", but ${unreadable}, so there's no telling whether it's private`,
          });
        }
      }
    }
    const named = parseEntryFilename(name);
    if (!named) {
      errors.push({ rule: 'entry-filename', message: `${file} isn't named YYYY-MM-DD-<slug>.md` });
      continue;
    }
    const date = isoDay(data.date);
    if (date !== named.date) {
      errors.push({
        rule: 'entry-date-mismatch',
        message: `${file} is named for ${named.date} but its date is ${date ?? String(data.date)}`,
      });
    }
  }
  return { errors };
};

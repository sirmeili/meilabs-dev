// Build rules for Entries (entries/YYYY-MM-DD-<slug>.md under the content root).
// They read the files themselves: Astro's content sync only checks the shape.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { isoDay, parseEntryFilename } from '../entries/files.ts';
import { parseAboutRef, parseSource, type RefType, type Source } from '../entries/model.ts';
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
 * The ids of the items that exist, for every ref type (REF_TYPES in
 * src/entries/model.ts), read from the content root and the GitHub source.
 * Used for `about:` refs and for Sources that name an item.
 */
async function knownItems(contentRoot: string, github: GitHubSource): Promise<Record<RefType, Set<string>>> {
  return {
    project: new Set(await stubIds(contentRoot, 'project')),
    prototype: new Set(await stubIds(contentRoot, 'prototype')),
    course: await courseSlugs(contentRoot),
    skill: new Set((await findSkills({ contentRoot, github })).map((s) => s.id)),
    ...learningRefs((await readLearning(contentRoot)).tracks),
  };
}

/** Whether a well-formed Source names something that exists (urls, commits and issues are format-checked only). */
function sourceExists(source: Source, known: Record<RefType, Set<string>>): boolean {
  return source.kind === 'url' || source.kind === 'commit' || source.kind === 'issue' || known[source.kind].has(source.id);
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

/** "project: widget": how a raw ref or Source reads in a message. */
function describeRef(ref: unknown): string {
  if (ref && typeof ref === 'object') {
    return Object.entries(ref).map(([k, v]) => `${k}: ${String(v)}`).join(', ') || '{}';
  }
  return String(ref);
}

export const entryRules: BuildRule = async ({ contentRoot, github }) => {
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  const known = await knownItems(contentRoot, github);
  for (const { name, data } of await readEntryFiles(contentRoot)) {
    const file = `entries/${name}`;
    const about = Array.isArray(data.about) ? data.about : [];
    for (const ref of about) {
      const parsed = parseAboutRef(ref);
      if (!parsed) {
        errors.push({ rule: 'broken-ref', message: `${file} is about "${describeRef(ref)}", which doesn't exist` });
      } else if (!known[parsed.type].has(parsed.id)) {
        // A draft may name an item that doesn't exist yet (a pending ref); it can't be published until it does.
        if (data.draft === true) {
          warnings.push({
            rule: 'pending-ref',
            message: `${file} is about "${describeRef(ref)}", which doesn't exist yet, so it must stay a draft`,
          });
        } else {
          errors.push({ rule: 'broken-ref', message: `${file} is about "${describeRef(ref)}", which doesn't exist` });
        }
      }
    }
    const sources = Array.isArray(data.sources) ? data.sources : [];
    for (const source of sources) {
      const parsed = parseSource(source);
      if (!parsed) {
        errors.push({
          rule: 'broken-ref',
          message: `${file} has a Source "${describeRef(source)}" that isn't a url (with a title), commit, issue, course, skill or record`,
        });
      } else if (!sourceExists(parsed, known)) {
        errors.push({ rule: 'broken-ref', message: `${file} has a Source "${describeRef(source)}", which doesn't exist` });
      }
      if (parsed?.kind === 'commit') {
        // "Based on" hides commits in private repos, so it must know each repo's visibility.
        const unreadable = await repoUnreadable(github, parsed.repo);
        if (unreadable) {
          errors.push({
            rule: 'source-repo-unreadable',
            message: `${file} has a Source "${describeRef(source)}", but ${unreadable}, so there's no telling whether it's private`,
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
  return { errors, warnings };
};

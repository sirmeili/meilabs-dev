// Entries' dates and Sources, read from their frontmatter: in the content root,
// and in the drafts of open /journal PRs.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { isoDay, parseEntryFilename } from '../../../../../src/entries/files.ts';
import { parseSource, type Source } from '../../../../../src/entries/model.ts';
import type { GitHubSource } from '../../../../../src/github/index.ts';

export interface EntrySources {
  /** YYYY-MM-DD, or null when the `date` field is missing or broken. */
  date: string | null;
  sources: Source[];
}

/** An Entry file's date and well-formed Sources; broken ones are the content check's job. */
export function entrySources(text: string): EntrySources {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  let data: unknown;
  try {
    data = parseYaml(front);
  } catch {
    data = null;
  }
  const fields = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const raw = Array.isArray(fields.sources) ? fields.sources : [];
  return {
    date: isoDay(fields.date),
    sources: raw.map(parseSource).filter((s): s is Source => s !== null),
  };
}

/** Every Entry in the content root, drafts included. */
export async function localEntries(contentRoot: string): Promise<EntrySources[]> {
  const dir = path.join(contentRoot, 'entries');
  const names = await readdir(dir).catch(() => [] as string[]);
  return Promise.all(
    names.filter((n) => parseEntryFilename(n)).map(async (n) => entrySources(await readFile(path.join(dir, n), 'utf8'))),
  );
}

/** The Entry drafts in this repo's open PRs from journal/ branches, as they are on those branches. */
export async function openJournalDrafts(github: GitHubSource, repo: string): Promise<EntrySources[]> {
  const pulls = (await github.listPullRequests(repo, { state: 'open' })).filter((p) => p.headRef.startsWith('journal/'));
  const drafts: EntrySources[] = [];
  for (const pull of pulls) {
    const files = (await github.listPullRequestFiles(repo, pull.number)).filter(
      (f) => f.startsWith('entries/') && parseEntryFilename(f),
    );
    for (const file of files) {
      const text = await github.readFile(repo, file, { ref: pull.headRef });
      if (text !== null) drafts.push(entrySources(text));
    }
  }
  return drafts;
}

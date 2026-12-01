// /journal's entry-path helper (spec #38, ticket #40): given a date and the
// title the Owner confirmed, it prints the path of the new Entry's file. The
// slug is the Entry's page address and its id, whatever its date, so a slug
// already used by any Entry gets a short suffix.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'entry-path.ts');

async function contentRoot(entryFiles: string[] = []): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'journal-entry-path-'));
  await mkdir(path.join(root, 'entries'));
  for (const file of entryFiles) await writeFile(path.join(root, 'entries', file), '---\n---\n');
  return root;
}

function entryPath(root: string, date: string, title: string) {
  const run = spawnSync('node', [HELPER, '--content-root', root, '--date', date, '--title', title], { encoding: 'utf8' });
  return { status: run.status, stdout: run.stdout.trim(), stderr: run.stderr };
}

describe('the entry-path helper', () => {
  it('names the file after the date and a slug of the title', async () => {
    const root = await contentRoot();

    expect(entryPath(root, '2026-11-20', 'Tried the eval harness on the bench')).toMatchObject({
      status: 0,
      stdout: 'entries/2026-11-20-tried-the-eval-harness-on-the-bench.md',
    });
  });

  it('drops accents, punctuation and apostrophes from the slug', async () => {
    const root = await contentRoot();

    expect(entryPath(root, '2026-11-20', 'Café notes: why it didn’t work (again)!').stdout).toBe(
      'entries/2026-11-20-cafe-notes-why-it-didnt-work-again.md',
    );
  });

  it('keeps a long slug to whole words, at most 60 characters', async () => {
    const root = await contentRoot();
    const title = 'A very long title about everything that happened while moving the build to the hosted builder';
    const slug = path.basename(entryPath(root, '2026-11-20', title).stdout, '.md').slice('2026-11-20-'.length);

    expect(slug).toBe('a-very-long-title-about-everything-that-happened-while');
  });

  it('adds a suffix when an Entry on another date already has the slug', async () => {
    const root = await contentRoot(['2026-10-02-first-light.md']);

    expect(entryPath(root, '2026-11-20', 'First light').stdout).toBe('entries/2026-11-20-first-light-2.md');
  });

  it('counts the suffix up past slugs already suffixed', async () => {
    const root = await contentRoot(['2026-10-02-first-light.md', '2026-10-09-first-light-2.md']);

    expect(entryPath(root, '2026-11-20', 'First light').stdout).toBe('entries/2026-11-20-first-light-3.md');
  });

  it('refuses a title with nothing to make a slug from', async () => {
    const root = await contentRoot();
    const run = entryPath(root, '2026-11-20', '!!!');

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/slug/);
  });

  it('refuses a date that isn’t YYYY-MM-DD', async () => {
    const root = await contentRoot();
    const run = entryPath(root, '20 Nov 2026', 'First light');

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/YYYY-MM-DD/);
  });
});

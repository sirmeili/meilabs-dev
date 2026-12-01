// Guard: the GitHub source (src/github/) is the only code that talks to
// GitHub, so fixture builds really do cover everything a live build reads, and
// Repo skills' helpers (.claude/skills/) reach GitHub only through it too.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';

const TALKS_TO_GITHUB = /api\.github\.com|\bfetch\s*\(|octokit|child_process[\s\S]*\bgh\b/;

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((e) => e.isFile() && /\.(ts|mts|js|mjs|astro)$/.test(e.name))
    .map((e) => path.join(e.parentPath, e.name));
}

it('nothing outside the GitHub source module calls GitHub', async () => {
  const githubModule = path.join(repoRoot, 'src', 'github') + path.sep;
  const files = [
    ...(await sourceFiles(path.join(repoRoot, 'src'))),
    ...(await sourceFiles(path.join(repoRoot, '.claude', 'skills'))),
    path.join(repoRoot, 'astro.config.ts'),
  ];
  const offenders: string[] = [];
  for (const file of files) {
    if (file.startsWith(githubModule)) continue;
    if (TALKS_TO_GITHUB.test(await readFile(file, 'utf8'))) offenders.push(path.relative(repoRoot, file));
  }

  expect(offenders).toEqual([]);
});

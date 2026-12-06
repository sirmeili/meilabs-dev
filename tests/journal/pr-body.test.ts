// /journal's PR-body helper (spec #38, amended for batches): `/journal pr`
// opens one PR for a batch of runs, each run one commit whose message carries
// its part of the PR body between <!-- journal:pr-body --> markers. The helper
// rebuilds the body from the batch's commits, oldest run first, under a list
// of the batch's Entries with whether each is shown on the site when merged or stays hidden.
import { spawnSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, git, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'journal', 'helper', 'pr-body.ts');

const entry = (title: string, draft: boolean) =>
  `---\ntitle: ${title}\ndate: 2026-11-28\nkind: note\nabout: []\ndraft: ${draft}\nsources: []\n---\nBody.\n`;

it('builds the body from every run in the batch, oldest first, listing each Entry’s state', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'journal-pr-body-'));
  const origin = path.join(dir, 'origin.git');
  const clone = path.join(dir, 'clone');
  git(dir, ['init', '-q', '--bare', origin]);
  git(dir, ['clone', '-q', origin, clone]);
  await writeFiles(clone, { 'entries/2026-01-01-old.md': entry('Old', false) });
  git(clone, ['add', '.']);
  git(clone, ['commit', '-q', '-m', 'An Entry already on main']);
  git(clone, ['push', '-q', 'origin', 'HEAD:main']);
  git(clone, ['switch', '-q', '-c', 'journal/2026-11-28']);

  const commit = async (files: Record<string, string>, message: string) => {
    await writeFiles(clone, files);
    git(clone, ['add', '.']);
    git(clone, ['commit', '-q', '--cleanup=verbatim', '-m', message]);
  };
  await commit(
    { 'entries/2026-11-28-first.md': entry('First', true) },
    [
      '/journal note, 2026-11-28',
      '',
      '<!-- journal:pr-body -->',
      '## First (`entries/2026-11-28-first.md`)',
      '',
      'Kind: note. Sources: none.',
      '<!-- /journal:pr-body -->',
    ].join('\n'),
  );
  await commit(
    { 'entries/2026-11-28-second.md': entry('Second', true) },
    [
      '/journal catch-up, 2026-11-29',
      '',
      '<!-- journal:pr-body -->',
      '## Second (`entries/2026-11-28-second.md`)',
      '',
      'Thread: the second one',
      '',
      '## Skipped Threads',
      '',
      '- a skipped one: owner/repo@abc1234',
      '<!-- /journal:pr-body -->',
    ].join('\n'),
  );
  // In `/journal pr` the Owner publishes the first: a commit with no body part.
  await commit({ 'entries/2026-11-28-first.md': entry('First', false) }, 'Publish entries/2026-11-28-first.md');

  const run = spawnSync('node', [HELPER], { cwd: clone, encoding: 'utf8', env: cleanEnv() });

  expect(run.stderr).toBe('');
  expect(run.status).toBe(0);
  expect(run.stdout).toBe(
    [
      '## Entries in this batch',
      '',
      '- `entries/2026-11-28-first.md`: shown on the site when merged (`draft: false`)',
      '- `entries/2026-11-28-second.md`: hidden (stays a draft)',
      '',
      '## First (`entries/2026-11-28-first.md`)',
      '',
      'Kind: note. Sources: none.',
      '',
      '## Second (`entries/2026-11-28-second.md`)',
      '',
      'Thread: the second one',
      '',
      '## Skipped Threads',
      '',
      '- a skipped one: owner/repo@abc1234',
      '',
    ].join('\n'),
  );
});

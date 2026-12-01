// Which parts of .claude/ git tracks (spec #38): Repo skills under
// .claude/skills/ are tracked; the rest of .claude/ (local settings,
// worktrees, transcripts) stays out of git.
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../src/config.ts';

function ignored(file: string): boolean {
  const run = spawnSync('git', ['check-ignore', '--quiet', '--no-index', file], { cwd: repoRoot });
  if (run.status !== 0 && run.status !== 1) throw new Error(`git check-ignore failed: ${run.stderr}`);
  return run.status === 0;
}

describe('the .claude folder', () => {
  it('tracks files under .claude/skills/', () => {
    expect(ignored('.claude/skills/journal/SKILL.md')).toBe(false);
    expect(ignored('.claude/skills/journal/helper/candidates.ts')).toBe(false);
  });

  it('ignores everything else under .claude/', () => {
    expect(ignored('.claude/settings.local.json')).toBe(true);
    expect(ignored('.claude/worktrees/some-agent/README.md')).toBe(true);
    expect(ignored('.claude/agents/notes.md')).toBe(true);
  });
});

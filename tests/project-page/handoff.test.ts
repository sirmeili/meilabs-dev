// /project-page's handoff helper (spec #88, ticket #90): it turns a Handoff's
// milestone table into the `gh` script the Owner runs in the Project's repo,
// as RollCall's Handoff (#76) did by hand.
//
// Each test writes a milestone table, runs the helper for the script, then
// runs that script with a fake `gh` first on the PATH. The fake logs every
// call, answers a milestone's creation with the next milestone number, and
// fails the call numbered FAKE_GH_FAIL_AT when that's set.
import { spawnSync } from 'node:child_process';
import { chmod, mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'handoff.ts');

/** A `gh` that logs its arguments (one call a line, arguments tab-separated) and numbers milestones from 1. */
const FAKE_GH = `#!/usr/bin/env bash
dir=$(dirname "$0")
calls=$(( $(cat "$dir/calls" 2>/dev/null || echo 0) + 1 ))
echo "$calls" > "$dir/calls"
(IFS=$'\\t'; echo "$*") >> "$dir/log"
if [ "\${FAKE_GH_FAIL_AT:-}" = "$calls" ]; then echo "gh: HTTP 422" >&2; exit 1; fi
if [ "$1 $2 $3" = "api -X POST" ]; then
  n=$(( $(cat "$dir/milestones" 2>/dev/null || echo 0) + 1 ))
  echo "$n" > "$dir/milestones"
  echo "$n"
fi
`;

interface Row {
  title: string;
  state: string;
  issues: number[];
}

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'project-page-handoff-'));
  const bin = path.join(dir, 'bin');
  await writeFiles(bin, { gh: FAKE_GH });
  await chmod(path.join(bin, 'gh'), 0o755);

  /** Runs the helper on `table` (written as JSON) with `args`. */
  async function helper(table: unknown, args: string[] = ['--repo', 'sirmeili/lab']) {
    await writeFiles(dir, { 'table.json': JSON.stringify(table) });
    return spawnSync('node', [HELPER, ...args, path.join(dir, 'table.json')], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  }

  return {
    helper,

    /** Writes the script for `table` and runs it with the fake `gh`; returns the run and the calls it made. */
    async apply(table: Row[], env: NodeJS.ProcessEnv = {}) {
      const made = await helper(table);
      if (made.status !== 0) throw new Error(`handoff failed (${made.status}): ${made.stderr}`);
      await writeFiles(dir, { 'milestones.sh': made.stdout });
      const run = spawnSync('bash', [path.join(dir, 'milestones.sh')], {
        cwd: dir,
        encoding: 'utf8',
        env: { ...cleanEnv(), PATH: `${bin}${path.delimiter}${process.env.PATH}`, ...env },
      });
      const log = await readFile(path.join(bin, 'log'), 'utf8').catch(() => '');
      return { run, calls: log.split('\n').filter(Boolean).map((line) => line.split('\t')) };
    },
  };
}

describe('the handoff helper', () => {
  it('creates a closed milestone, assigns its issues, then closes it', async () => {
    const s = await setup();
    const { run, calls } = await s.apply([{ title: 'M1 Server core', state: 'closed', issues: [6, 7] }]);

    expect(run.status).toBe(0);
    expect(calls).toEqual([
      ['api', '-X', 'POST', 'repos/sirmeili/lab/milestones', '-f', 'title=M1 Server core', '--jq', '.number'],
      ['api', '-X', 'PATCH', 'repos/sirmeili/lab/issues/6', '-F', 'milestone=1', '--silent'],
      ['api', '-X', 'PATCH', 'repos/sirmeili/lab/issues/7', '-F', 'milestone=1', '--silent'],
      ['api', '-X', 'PATCH', 'repos/sirmeili/lab/milestones/1', '-f', 'state=closed', '--silent'],
    ]);
    expect(run.stdout).toBe('M1 Server core → #1 (closed, 2 issues)\n');
  });
});

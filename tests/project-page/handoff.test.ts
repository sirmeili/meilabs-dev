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

  it('creates the milestones in table order, closed ones first, each with every one of its issues', async () => {
    const s = await setup();
    const { run, calls } = await s.apply([
      { title: 'M1 Server core', state: 'closed', issues: [6] },
      { title: 'M5 Printer link', state: 'closed', issues: [20, 21] },
      { title: 'M10 Print requests, Phase 2', state: 'open', issues: [79, 80, 217] },
    ]);

    expect(run.status).toBe(0);
    expect(calls.filter((c) => c[2] === 'POST').map((c) => c[5])).toEqual([
      'title=M1 Server core',
      'title=M5 Printer link',
      'title=M10 Print requests, Phase 2',
    ]);
    const assigned = calls.filter((c) => c[3].includes('/issues/')).map((c) => `${c[3].split('/').pop()}:${c[5]}`);
    expect(assigned).toEqual(['6:milestone=1', '20:milestone=2', '21:milestone=2', '79:milestone=3', '80:milestone=3', '217:milestone=3']);
    expect(run.stdout).toBe(
      [
        'M1 Server core → #1 (closed, 1 issues)',
        'M5 Printer link → #2 (closed, 2 issues)',
        'M10 Print requests, Phase 2 → #3 (open, 3 issues)',
        '',
      ].join('\n'),
    );
  });

  it('closes each closed milestone after its own issues are assigned, and leaves an open one open', async () => {
    const s = await setup();
    const { calls } = await s.apply([
      { title: 'M1 Server core', state: 'closed', issues: [6, 7] },
      { title: 'M2 Web UI', state: 'closed', issues: [11] },
      { title: 'M4 Enclosure', state: 'open', issues: [87] },
    ]);

    const steps = calls.map((c) => (c[2] === 'POST' ? 'create' : c[3].includes('/issues/') ? `assign ${c[3].split('/').pop()}` : `close ${c[3].split('/').pop()}`));
    expect(steps).toEqual(['create', 'assign 6', 'assign 7', 'close 1', 'create', 'assign 11', 'close 2', 'create', 'assign 87']);
  });

  it('creates and closes an empty closed milestone', async () => {
    const s = await setup();
    const { run, calls } = await s.apply([{ title: "M0a Prove reading, phone's", state: 'closed', issues: [] }]);

    expect(run.status).toBe(0);
    expect(calls).toEqual([
      ['api', '-X', 'POST', 'repos/sirmeili/lab/milestones', '-f', "title=M0a Prove reading, phone's", '--jq', '.number'],
      ['api', '-X', 'PATCH', 'repos/sirmeili/lab/milestones/1', '-f', 'state=closed', '--silent'],
    ]);
    expect(run.stdout).toBe("M0a Prove reading, phone's → #1 (closed, 0 issues)\n");
  });

  it('stops on the first failure', async () => {
    const s = await setup();
    const table = [
      { title: 'M1 Server core', state: 'closed', issues: [6, 7] },
      { title: 'M2 Web UI', state: 'closed', issues: [11] },
    ];

    // The third call assigns #7.
    const assigning = await s.apply(table, { FAKE_GH_FAIL_AT: '3' });
    expect(assigning.run.status).not.toBe(0);
    expect(assigning.calls).toHaveLength(3);
    expect(assigning.run.stdout).toBe('');
    expect(assigning.run.stderr).toContain('HTTP 422');
  });

  it('stops when creating a milestone fails', async () => {
    const s = await setup();
    const { run, calls } = await s.apply([{ title: 'M1 Server core', state: 'closed', issues: [6] }], { FAKE_GH_FAIL_AT: '1' });

    expect(run.status).not.toBe(0);
    expect(calls).toHaveLength(1);
    expect(run.stdout).toBe('');
  });
});

describe('a table the helper refuses', () => {
  const refuses = async (table: unknown, why: RegExp, args?: string[]) => {
    const s = await setup();
    const made = await s.helper(table, args);
    expect(made.status).toBe(1);
    expect(made.stdout).toBe('');
    expect(made.stderr).toMatch(why);
  };

  it('an open milestone before a closed one', () =>
    refuses(
      [
        { title: 'M4 Enclosure', state: 'open', issues: [87] },
        { title: 'M1 Server core', state: 'closed', issues: [6] },
      ],
      /M1 Server core.*closed.*after.*open/,
    ));

  it('an issue in two milestones', () =>
    refuses(
      [
        { title: 'M1 Server core', state: 'closed', issues: [6] },
        { title: 'M2 Web UI', state: 'closed', issues: [11, 6] },
      ],
      /#6.*M1 Server core.*M2 Web UI/,
    ));

  it('a title twice', () =>
    refuses(
      [
        { title: 'M1 Server core', state: 'closed', issues: [6] },
        { title: 'M1 Server core', state: 'open', issues: [7] },
      ],
      /M1 Server core.*twice/,
    ));

  it('a row that is not a milestone', () => refuses([{ title: 'M1', state: 'done', issues: ['6'] }], /row 1/));

  it('no table', () => refuses({ title: 'M1 Server core', state: 'closed', issues: [] }, /list/));

  it('a repo that is not owner/name', () => refuses([], /owner\/name/, ['--repo', 'lab']));
});

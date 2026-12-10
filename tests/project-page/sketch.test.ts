// /project-page's sketch helper (spec #88, ticket #93): it checks a drawn
// Sketch against the build's Sketch rules, and that it's drawn on the
// Sketch's frame, before it goes in the image folder.
//
// Each test writes a Sketch to a temp folder, runs the helper from there (not
// the repo root, as the build runs) and reads its JSON.
import { spawnSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'sketch.ts');

/** A Sketch drawn as RollCall's is: on the frame, unfilled, inked with a site colour variable. */
const sketch = (body: string, viewBox = '0 0 1000 520') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none"><g stroke="var(--loop-ink)">${body}</g></svg>`;
const SURFACE = '<rect x="20" y="40" width="620" height="414" rx="10" fill="var(--bg-card)"/>';

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'project-page-sketch-'));
  return {
    write: (files: Record<string, string>) => writeFiles(dir, files),
    run: (...args: string[]) => spawnSync('node', [HELPER, ...args], { cwd: dir, encoding: 'utf8', env: cleanEnv() }),
    /** Runs the helper and returns the rules its errors name, failing on a non-zero exit. */
    check(...args: string[]) {
      const run = this.run(...args);
      expect(run.status, run.stderr).toBe(0);
      return JSON.parse(run.stdout) as { file: string; errors: { rule: string; message: string }[] };
    },
  };
}

const rules = (result: { errors: { rule: string }[] }) => result.errors.map((e) => e.rule);

describe('checking a Sketch', () => {
  it("passes RollCall's Sketch, the worked example", async () => {
    const s = await setup();

    const result = s.check(path.join(repoRoot, 'projects', 'rollcall', 'sketch.svg'));

    expect(result.errors).toEqual([]);
  });

  it('passes a Sketch inked with currentColor and the site colour variables', async () => {
    const s = await setup();
    await s.write({ 'sketch.svg': sketch(`${SURFACE}<circle cx="40" cy="53" r="3" fill="currentColor"/>`) });

    expect(s.check('sketch.svg')).toEqual({ file: 'sketch.svg', errors: [] });
  });

  it('names the fixed colours a Sketch uses, as the build does', async () => {
    const s = await setup();
    await s.write({ 'sketch.svg': sketch(`${SURFACE}<path d="M20 66 L640 66" stroke="#333"/><circle r="3" fill="var(--not-a-site-colour)"/>`) });

    const result = s.check('sketch.svg');

    expect(rules(result)).toEqual(['sketch-fixed-colour']);
    expect(result.errors[0].message).toContain('#333, var(--not-a-site-colour)');
  });

  it('names shapes left with no fill, which the theme would fill black', async () => {
    const s = await setup();
    await s.write({ 'sketch.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 520"><circle r="3" stroke="currentColor"/></svg>' });

    const result = s.check('sketch.svg');

    expect(rules(result)).toEqual(['sketch-fixed-colour']);
    expect(result.errors[0].message).toContain('<circle>');
  });

  it("refuses a link into the repo only when it's named as private", async () => {
    const s = await setup();
    await s.write({ 'sketch.svg': sketch(`<!-- traced from github.com/sirmeili/lab -->${SURFACE}`) });

    expect(s.check('sketch.svg').errors).toEqual([]);
    expect(rules(s.check('sketch.svg', '--private-repo', 'sirmeili/lab'))).toEqual(['private-repo-leak']);
  });

  it("refuses a Sketch not drawn on the 1000×520 frame its screenshots' boxes are placed on", async () => {
    const s = await setup();
    await s.write({ 'wide.svg': sketch(SURFACE, '0 0 1200 520'), 'none.svg': SURFACE.replace('<rect', '<svg xmlns="http://www.w3.org/2000/svg" fill="none"><rect') + '</svg>' });

    const wide = s.check('wide.svg');
    expect(rules(wide)).toEqual(['sketch-frame']);
    expect(wide.errors[0].message).toContain('0 0 1000 520');
    expect(rules(s.check('none.svg'))).toEqual(['sketch-frame']);
  });

  it('refuses no Sketch, and a file it cannot read', async () => {
    const s = await setup();

    expect(s.run().status).toBe(1);
    const missing = s.run('gone.svg');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('gone.svg');
  });
});

// /project-page's wordmark helper (spec #88, ticket #94): it checks Wordmark
// candidates against the build's Wordmark rules before the Owner sees them,
// and puts each one that passes into the hero of a built Project page, for
// the shoot helper to render.
//
// Each test writes candidate SVGs (and, for the hero, a built page) to a
// temp folder, runs the helper and reads its JSON and the pages it wrote.
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv, writeFiles } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'wordmark.ts');

/** A candidate within the rules: its name in currentColor, so it follows the theme. */
const INKED = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40"><text x="0" y="30" fill="currentColor">Lab</text></svg>';

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'project-page-wordmark-'));
  return {
    dir,
    /** Writes files under the temp folder. */
    write: (files: Record<string, string>) => writeFiles(dir, files),
    /** Runs the helper from the temp folder. */
    run: (...args: string[]) => spawnSync('node', [HELPER, ...args], { cwd: dir, encoding: 'utf8', env: cleanEnv() }),
    /** Runs the helper and returns its JSON, failing on a non-zero exit. */
    check(...args: string[]) {
      const run = this.run(...args);
      expect(run.status, run.stderr).toBe(0);
      return JSON.parse(run.stdout) as { file: string; errors: { rule: string; message: string }[]; warnings: { rule: string; message: string }[]; page?: string }[];
    },
  };
}

describe('checking candidates against the Wordmark rules', () => {
  it('passes a candidate within the rules, and names the rule a candidate breaks', async () => {
    const s = await setup();
    await s.write({
      'a.svg': INKED,
      'b.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40"><style>text { fill: red }</style><text x="0" y="30" fill="currentColor">Lab</text></svg>',
      'c.svg': '<p>Lab</p>',
    });

    const results = s.check('a.svg', 'b.svg', 'c.svg');

    expect(results.map((r) => [r.file, r.errors.map((e) => e.rule)])).toEqual([
      ['a.svg', []],
      ['b.svg', ['unsafe-wordmark']],
      ['c.svg', ['invalid-wordmark']],
    ]);
    expect(results[1].errors[0].message).toContain('b.svg has <style>');
  });

  it('warns, as the build does, about a candidate with no colour that follows the theme', async () => {
    const s = await setup();
    await s.write({ 'fixed.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40"><text x="0" y="30" fill="#222">Lab</text></svg>' });

    const [result] = s.check('fixed.svg');

    expect(result.errors).toEqual([]);
    expect(result.warnings.map((w) => w.rule)).toEqual(['wordmark-fixed-colours']);
  });

  it('counts a site colour variable as following the theme, run from outside the repo', async () => {
    const s = await setup();
    await s.write({ 'site.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40"><text x="0" y="30" fill="var(--text-primary)">Lab</text></svg>' });

    const [result] = s.check('site.svg');

    expect(result).toMatchObject({ file: 'site.svg', errors: [], warnings: [] });
  });

  it("refuses a link into the repo only when it's named as private", async () => {
    const s = await setup();
    await s.write({ 'leaky.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40"><!-- from github.com/sirmeili/lab --><text x="0" y="30" fill="currentColor">Lab</text></svg>' });

    expect(s.check('leaky.svg')[0].errors).toEqual([]);
    expect(s.check('leaky.svg', '--private-repo', 'sirmeili/lab')[0].errors.map((e) => e.rule)).toEqual(['private-repo-leak']);
  });

  it('refuses no candidates, and a file it cannot read', async () => {
    const s = await setup();

    expect(s.run().status).toBe(1);
    const missing = s.run('gone.svg');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('gone.svg');
  });
});

/** A built Project page, cut down: the hero's heading as the build writes it, between the rest of the page. */
const builtPage = (heading: string) =>
  `<!DOCTYPE html><html><head><link rel="stylesheet" href="/_astro/site.css"></head><body><header class="project-hero"><div class="hero-text">${heading}<p class="hero-tagline">A tagline</p></div></header></body></html>`;

describe('putting candidates in the hero', () => {
  it('writes a copy of the page beside it for each candidate, with the candidate as the Wordmark, named for the Project', async () => {
    const s = await setup();
    await s.write({ 'a.svg': INKED, 'out/projects/lab/index.html': builtPage('<h1 class="page-title">Lab &amp; Co</h1>') });

    const [result] = s.check('a.svg', '--page', 'out/projects/lab/index.html');

    expect(result.page).toBe(path.join(s.dir, 'out/projects/lab/a.html'));
    expect(await readFile(result.page!, 'utf8')).toBe(
      builtPage(
        '<h1 class="page-title"><svg class="wordmark" role="img" aria-label="Lab &amp; Co" style="--wordmark-ratio: 5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40"><text x="0" y="30" fill="currentColor">Lab</text></svg></h1>',
      ),
    );
  });

  it("replaces a Wordmark the page already has, and writes no page for a candidate that breaks the rules", async () => {
    const s = await setup();
    const old = '<svg class="wordmark" role="img" aria-label="Lab" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="5" fill="currentColor"/></svg>';
    await s.write({
      'a.svg': INKED,
      'b.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40" onload="alert(1)"><text fill="currentColor">Lab</text></svg>',
      'out/index.html': builtPage(`<h1 class="page-title">${old}</h1>`),
    });

    const results = s.check('a.svg', 'b.svg', '--page', 'out/index.html');

    expect(await readFile(results[0].page!, 'utf8')).toContain('<h1 class="page-title"><svg class="wordmark" role="img" aria-label="Lab" style="--wordmark-ratio: 5"');
    expect(await readFile(results[0].page!, 'utf8')).not.toContain('<circle');
    expect(results[1].page).toBeUndefined();
  });

  it("refuses a page with no Project page hero's heading", async () => {
    const s = await setup();
    await s.write({ 'a.svg': INKED, 'out/index.html': '<!DOCTYPE html><html><body><h1>Elsewhere</h1></body></html>' });

    const run = s.run('a.svg', '--page', 'out/index.html');

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('page-title');
  });

  it('refuses a candidate whose copy would overwrite the page', async () => {
    const s = await setup();
    const page = builtPage('<h1 class="page-title">Lab</h1>');
    await s.write({ 'index.svg': INKED, 'out/index.html': page });

    const run = s.run('index.svg', '--page', 'out/index.html');

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('index.svg');
    expect(await readFile(path.join(s.dir, 'out/index.html'), 'utf8')).toBe(page);
  });

  it('refuses a page it cannot read', async () => {
    const s = await setup();
    await s.write({ 'a.svg': INKED });

    const run = s.run('a.svg', '--page', 'out/gone.html');

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('out/gone.html');
  });
});

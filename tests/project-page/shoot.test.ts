// /project-page's shoot helper (spec #88, ticket #91): it opens a URL in the
// pre-installed Playwright Chromium and writes one PNG per theme and width,
// setting the theme the way the site's toggle does.
//
// Each test serves a small static page from this process, runs the helper
// against it and reads the PNGs it wrote. The page, like the site, sets
// `data-theme` from localStorage before paint and colours itself only from
// that attribute, so a shot comes out dark only if the theme was set as the
// toggle sets it.
import { execFile } from 'node:child_process';
import { readdir, readFile, mkdtemp } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'shoot.ts');

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>
  const mode = localStorage.getItem('meilabs-theme');
  if (mode === 'light' || mode === 'dark') document.documentElement.dataset.theme = mode;
</script>
<style>
  html { background: #fff; color: #111; }
  html[data-theme="dark"] { background: #111; color: #eee; }
  body { margin: 0; font: 16px sans-serif; }
  main { padding: 24px; }
</style>
</head>
<body><main><h1>A fixture page</h1><p>Shot in each theme and width.</p>
<div class="window" style="position: absolute; top: 200px; left: 40px; box-sizing: border-box; width: 300px; height: 120px; border: 1px solid">One part of the page</div></main></body>
</html>`;

let server: http.Server;
let url: string;

beforeAll(async () => {
  server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(PAGE);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

/** Runs the helper (asynchronously, so this process can serve the page) and returns how it ended. */
async function shoot(...args: string[]) {
  try {
    const { stdout, stderr } = await promisify(execFile)('node', [HELPER, ...args], { cwd: repoRoot, env: cleanEnv() });
    return { status: 0, stdout, stderr };
  } catch (e) {
    const err = e as { code?: number; stdout: string; stderr: string };
    return { status: err.code ?? 1, stdout: err.stdout, stderr: err.stderr };
  }
}

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(png: Buffer) {
  expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

describe('shooting a page', () => {
  it('writes one PNG per theme and width, named for both, at that width', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--name', 'page', '--theme', 'dark,light', '--width', '1280,390');

    expect(run.status, run.stderr).toBe(0);
    expect((await readdir(out)).sort()).toEqual(['page-dark-1280.png', 'page-dark-390.png', 'page-light-1280.png', 'page-light-390.png']);
    for (const theme of ['dark', 'light']) {
      expect(pngSize(await readFile(path.join(out, `page-${theme}-1280.png`)))).toEqual({ width: 1280, height: 900 });
      expect(pngSize(await readFile(path.join(out, `page-${theme}-390.png`)))).toEqual({ width: 390, height: 844 });
    }
  });

  it('sets the theme as the toggle does, so dark and light come out different', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--name', 'page', '--theme', 'dark,light', '--width', '1280');

    expect(run.status, run.stderr).toBe(0);
    const dark = await readFile(path.join(out, 'page-dark-1280.png'));
    const light = await readFile(path.join(out, 'page-light-1280.png'));
    expect(dark.equals(light)).toBe(false);
  });

  it('prints the files it wrote', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--theme', 'light', '--width', '390');

    expect(run.status, run.stderr).toBe(0);
    expect(JSON.parse(run.stdout)).toEqual([path.join(out, 'shot-light-390.png')]);
  });

  it('shoots at a device scale, so a 2x shot has twice the pixels of its width', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--name', 'page', '--theme', 'light', '--width', '840,390', '--scale', '2');

    expect(run.status, run.stderr).toBe(0);
    expect(pngSize(await readFile(path.join(out, 'page-light-840.png')))).toEqual({ width: 1680, height: 1800 });
    expect(pngSize(await readFile(path.join(out, 'page-light-390.png')))).toEqual({ width: 780, height: 1688 });
  });

  it('refuses a scale that is not a positive number', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--scale', 'big');

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('--scale must be a positive number: big');
    expect(await readdir(out)).toEqual([]);
  });

  it('shoots only the element a selector names, at its size', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--name', 'part', '--theme', 'dark', '--width', '1280', '--scale', '2', '--selector', '.window');

    expect(run.status, run.stderr).toBe(0);
    expect(pngSize(await readFile(path.join(out, 'part-dark-1280.png')))).toEqual({ width: 600, height: 240 });
  });

  it('fails, naming the selector, when nothing on the page matches it', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--theme', 'dark', '--width', '1280', '--selector', '.missing');

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('nothing on the page matches .missing');
    expect(await readdir(out)).toEqual([]);
  });

  it('refuses a theme the site has no toggle for', async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), 'project-page-shoot-'));

    const run = await shoot(url, '--out', out, '--theme', 'sepia');

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('sepia');
    expect(await readdir(out)).toEqual([]);
  });
});

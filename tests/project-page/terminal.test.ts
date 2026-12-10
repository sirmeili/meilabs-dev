// /project-page's terminal helper (spec #88, ticket #92): it turns a CLI's
// captured output into a page that `shoot --selector .terminal` can shoot, so
// a CLI's Surface gets a screenshot of rendered terminal output.
//
// Each test writes a capture, runs the helper and reads the page it wrote.
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../../src/config.ts';
import { cleanEnv } from '../support/git.ts';

const HELPER = path.join(repoRoot, '.claude', 'skills', 'project-page', 'helper', 'terminal.ts');
const ESC = '\x1b';

/** Writes `capture` to a file, runs the helper on it and returns how it ended and the page it wrote. */
async function render(capture: string, ...args: string[]) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'project-page-terminal-'));
  const input = path.join(dir, 'capture.txt');
  const out = path.join(dir, 'terminal.html');
  await writeFile(input, capture);
  const run = spawnSync('node', [HELPER, input, '--out', out, ...args], { cwd: repoRoot, env: cleanEnv(), encoding: 'utf8' });
  const html = run.status === 0 ? await readFile(out, 'utf8') : '';
  return { status: run.status, stdout: run.stdout, stderr: run.stderr, out, html };
}

const terminalOf = (html: string) => parseHTML(html).document.querySelector('.terminal');

describe('rendering terminal output', () => {
  it('writes a page whose .terminal shows the output as text, markup and all', async () => {
    const run = await render('$ lab list\n<none> & nothing yet\n');

    expect(run.status, run.stderr).toBe(0);
    expect(terminalOf(run.html)?.textContent).toContain('$ lab list\n<none> & nothing yet');
  });

  it("drops the escape codes and colours what they coloured, and nothing else", async () => {
    const run = await render(`${ESC}[1;32mok${ESC}[0m 3 spools\r\n${ESC}[2K${ESC}[31mlow${ESC}[39m: PLA\n`);

    expect(run.status, run.stderr).toBe(0);
    const terminal = terminalOf(run.html);
    expect(terminal?.textContent).toContain('ok 3 spools\nlow: PLA');
    expect(run.html).not.toContain(ESC);
    const styleOf = (text: string) => [...terminal!.querySelectorAll('span')].find((s) => s.textContent === text)?.getAttribute('style') ?? '';
    expect(styleOf('ok')).toMatch(/color/);
    expect(styleOf('ok')).toMatch(/font-weight/);
    expect(styleOf('low')).toMatch(/color/);
    expect(styleOf('low')).not.toBe(styleOf('ok'));
    expect([...terminal!.querySelectorAll('span')].some((s) => s.textContent?.includes('spools') && s.getAttribute('style'))).toBe(false);
  });

  it('keeps a colour set before a carriage return for what is written after it', async () => {
    const run = await render(`${ESC}[32m50%\r100%${ESC}[0m done\n`);

    expect(run.status, run.stderr).toBe(0);
    const terminal = terminalOf(run.html);
    expect(terminal?.textContent).toContain('100% done');
    expect(terminal?.textContent).not.toContain('50%');
    expect([...terminal!.querySelectorAll('span')].find((s) => s.textContent === '100%')?.getAttribute('style')).toBe('color: #98c379');
  });

  it('ignores a 24-bit colour cut short, as a terminal would', async () => {
    const run = await render(`${ESC}[38;2;10;20mcut${ESC}[0m\n`);

    expect(run.status, run.stderr).toBe(0);
    expect(run.html).not.toContain('undefined');
    expect(terminalOf(run.html)?.querySelector('span')).toBeNull();
  });

  it('heads the window with a title when given one', async () => {
    const run = await render('ok\n', '--title', 'lab — zsh');

    expect(run.status, run.stderr).toBe(0);
    expect(parseHTML(run.html).document.querySelector('.terminal')?.textContent).toContain('lab — zsh');
  });

  it('prints the page it wrote', async () => {
    const run = await render('ok\n');

    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout.trim()).toBe(run.out);
  });

  it('fails, naming the file, when the capture is missing', async () => {
    const run = spawnSync('node', [HELPER, '/nonexistent/capture.txt', '--out', path.join(os.tmpdir(), 'x.html')], { cwd: repoRoot, env: cleanEnv(), encoding: 'utf8' });

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('/nonexistent/capture.txt');
  });
});

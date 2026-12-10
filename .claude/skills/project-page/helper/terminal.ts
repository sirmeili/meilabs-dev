// The terminal helper: turns a CLI's captured output into a page showing it in
// a terminal window, for `/project-page`'s screenshot of a CLI Surface.
//
//   node .claude/skills/project-page/helper/terminal.ts <capture> --out <page.html>
//     [--title <text>]
//
// <capture> is the output as the terminal got it, escape codes and all (from
// `script`, or a CLI forced to colour). Colours, bold, dim, italic and
// underline are drawn as the codes ask; every other escape code (cursor moves,
// line clears, window titles) is dropped, and a carriage return keeps only
// what was written after it on its line, in the colours set before it, as a
// terminal shows a progress bar once it's done. The window is `.terminal`, sized to its text, so
//
//   node .claude/skills/project-page/helper/shoot.ts file://<page.html> \
//     --out <dir> --theme dark --width 1280 --scale 2 --selector .terminal
//
// shoots just the window. The window is dark in both themes: a terminal's
// colours are its own, not the site's.
//
// Prints the page's path. Exit 1 on a bad argument or an unreadable capture.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string' }, title: { type: 'string' } },
});
if (positionals.length !== 1 || !values.out) fail('usage: terminal.ts <capture> --out <page.html> [--title <text>]');
const capture = positionals[0];
const raw = await readFile(capture, 'utf8').catch((e: Error) => fail(`can't read ${capture}: ${e.message}`));

/** The 16 terminal colours (black, red, green, yellow, blue, magenta, cyan, white, then their bright forms). */
const PALETTE = [
  '#1d1f21', '#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#d7dae0',
  '#5c6370', '#ef8a91', '#b5e890', '#f0d197', '#8cc8ff', '#dd9ff0', '#7fd6e0', '#ffffff',
];
const FOREGROUND = '#d7dae0';
const BACKGROUND = '#1d1f21';

/** A colour from the 256-colour table: the 16, a 6×6×6 cube, then 24 greys. */
function colour256(n: number): string | undefined {
  if (!Number.isInteger(n) || n < 0 || n > 255) return undefined;
  if (n < 16) return PALETTE[n];
  if (n >= 232) {
    const v = 8 + (n - 232) * 10;
    return `rgb(${v}, ${v}, ${v})`;
  }
  const i = n - 16;
  const level = (c: number) => (c === 0 ? 0 : 55 + c * 40);
  return `rgb(${level(Math.floor(i / 36))}, ${level(Math.floor(i / 6) % 6)}, ${level(i % 6)})`;
}

interface Style {
  fg?: string;
  bg?: string;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
}

/** Applies one SGR sequence's parameters to a style. */
function applySgr(style: Style, params: number[]): Style {
  const next = { ...style };
  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    if (p === 0) for (const key of Object.keys(next)) delete next[key as keyof Style];
    else if (p === 1) next.bold = true;
    else if (p === 2) next.dim = true;
    else if (p === 3) next.italic = true;
    else if (p === 4) next.underline = true;
    else if (p === 22) {
      delete next.bold;
      delete next.dim;
    }
    else if (p === 23) delete next.italic;
    else if (p === 24) delete next.underline;
    else if (p >= 30 && p <= 37) next.fg = PALETTE[p - 30];
    else if (p >= 90 && p <= 97) next.fg = PALETTE[p - 90 + 8];
    else if (p === 39) delete next.fg;
    else if (p >= 40 && p <= 47) next.bg = PALETTE[p - 40];
    else if (p >= 100 && p <= 107) next.bg = PALETTE[p - 100 + 8];
    else if (p === 49) delete next.bg;
    else if (p === 38 || p === 48) {
      const key = p === 38 ? 'fg' : 'bg';
      let colour: string | undefined;
      if (params[i + 1] === 5) {
        colour = colour256(params[i + 2]);
        i += 2;
      } else if (params[i + 1] === 2) {
        const rgb = params.slice(i + 2, i + 5);
        // A sequence cut short, or out of range, sets no colour.
        if (rgb.length === 3 && rgb.every((c) => Number.isInteger(c) && c >= 0 && c <= 255)) colour = `rgb(${rgb.join(', ')})`;
        i += 4;
      }
      if (colour) next[key] = colour;
    }
  }
  return next;
}

function css(style: Style): string {
  const rules: string[] = [];
  if (style.fg) rules.push(`color: ${style.fg}`);
  if (style.bg) rules.push(`background: ${style.bg}`);
  if (style.bold) rules.push('font-weight: 700');
  if (style.dim) rules.push('opacity: .6');
  if (style.italic) rules.push('font-style: italic');
  if (style.underline) rules.push('text-decoration: underline');
  return rules.join('; ');
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The output as a terminal leaves it: each line only what was written after
 * its last carriage return, in the colours set before it.
 */
const settled = raw
  .replace(/\r\n/g, '\n')
  .split('\n')
  .map((line) => {
    const cut = line.lastIndexOf('\r');
    return (line.slice(0, Math.max(cut, 0)).match(/\x1b\[[0-9;]*m/g) ?? []).join('') + line.slice(cut + 1);
  })
  .join('\n')
  // Window titles and other OSC strings, ended by BEL or ST.
  .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
  .replace(/\n+$/, '');

// SGR sequences colour the text; every other escape sequence is dropped.
const SEQUENCE = /\x1b\[([0-9;?]*)([@-~])|\x1b[@-Z\\-_]/g;
let style: Style = {};
let body = '';
let at = 0;
const emit = (text: string) => {
  if (!text) return;
  const rules = css(style);
  body += rules ? `<span style="${rules}">${escapeHtml(text)}</span>` : escapeHtml(text);
};
for (const match of settled.matchAll(SEQUENCE)) {
  emit(settled.slice(at, match.index));
  at = match.index + match[0].length;
  if (match[2] === 'm') style = applySgr(style, (match[1] || '0').split(';').map((p) => (p === '' ? 0 : Number(p))));
}
emit(settled.slice(at));

const title = values.title ? `<div class="title">${escapeHtml(values.title)}</div>` : '';
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(values.title ?? 'Terminal')}</title>
<style>
  body { margin: 0; padding: 24px; background: transparent; }
  .terminal { display: inline-block; min-width: 480px; border-radius: 10px; overflow: hidden; background: ${BACKGROUND}; color: ${FOREGROUND}; box-shadow: 0 0 0 1px #3a3f4b; }
  .bar { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #2a2d33; }
  .bar i { width: 12px; height: 12px; border-radius: 50%; background: #4b5059; }
  .title { flex: 1; text-align: center; margin-right: 52px; font: 13px system-ui, sans-serif; color: #9da5b4; }
  pre { margin: 0; padding: 16px 20px 20px; font: 15px/1.45 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; white-space: pre; }
</style>
</head>
<body><div class="terminal"><div class="bar"><i></i><i></i><i></i>${title}</div><pre>${body}</pre></div></body>
</html>
`;

const out = path.resolve(values.out);
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, page);
console.log(out);

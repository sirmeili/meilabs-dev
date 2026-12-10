// The wordmark helper: checks Wordmark candidates against the build's own
// Wordmark rules (src/projects/wordmark.ts), and puts each one that passes in
// the hero of a built Project page, for `/project-page`'s Wordmark step.
// Prints JSON, one entry per candidate, in the order given:
//
//   node .claude/skills/project-page/helper/wordmark.ts <candidate.svg>...
//     [--private-repo owner/name] [--page <built page>.html]
//
//   [{ "file": "<as given>", "errors": [{ "rule", "message" }], "warnings": [...], "page": "<path>" }]
//
// Errors are what would fail the build (invalid-wordmark, unsafe-wordmark,
// and with --private-repo, private-repo-leak); warnings what it only warns
// about (wordmark-fixed-colours).
//
// With --page, each candidate with no errors gets a copy of that page beside
// it, <candidate's name>.html, its hero's heading drawn with the candidate as
// the build draws a Wordmark (wordmarkMarkup), named for the Project as the
// page names it. Its path is the entry's "page"; served with the build, the
// shoot helper can render it. Any built Project page will do.
//
// Runs from anywhere: the colour rule reads the site's colour variables from
// the repo's stylesheet. Exit 1 on a bad argument, an unreadable file, or a page with no Project
// page hero's heading; a candidate that breaks the rules still exits 0.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parseHTML } from 'linkedom';
import { wordmarkMarkup, wordmarkSvgFindings } from '../../../../src/projects/wordmark.ts';
import { atRepoRoot, repoPrivacy } from './svg-rules.ts';

/** The Project page hero's heading, as Hero.astro writes it: the Project's name, or its Wordmark. */
const HEADING = /(<h1\b[^>]*\bclass="page-title"[^>]*>)[\s\S]*?(<\/h1>)/;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'private-repo': { type: 'string' },
    page: { type: 'string' },
  },
});
if (positionals.length === 0) fail('usage: wordmark.ts <candidate.svg>... [--private-repo owner/name] [--page <built page>.html]');

const [pageFile, ...files] = atRepoRoot([values.page ?? '', ...positionals]);
const page = values.page === undefined ? undefined : await builtPage(values.page, pageFile);
/** Where a candidate's copy of the page goes: beside the page, named for the candidate. */
const shownAt = (built: { file: string }, file: string) => path.join(path.dirname(built.file), `${path.basename(file, path.extname(file))}.html`);
for (const [i, file] of (page ? positionals : []).entries()) {
  if (shownAt(page!, files[i]) === page!.file) fail(`${file}'s copy of the page would overwrite ${values.page}: rename the candidate`);
}

const project = repoPrivacy(values['private-repo']);

const results = [];
for (const [i, file] of positionals.entries()) {
  const svg = await readFile(files[i], 'utf8').catch((e: Error) => fail(`can't read ${file}: ${e.message}`));
  const findings = wordmarkSvgFindings({ svg, where: file }, project);
  let shown: string | undefined;
  if (page && findings.errors.length === 0) {
    shown = shownAt(page, files[i]);
    await writeFile(shown, page.html.replace(HEADING, (_, open: string, close: string) => `${open}${wordmarkMarkup(svg, page.name)}${close}`));
  }
  results.push({ file, ...findings, page: shown });
}

console.log(JSON.stringify(results, null, 2));

/** The built page, and the Project's name as its hero's heading gives it. */
async function builtPage(file: string, resolved: string) {
  const html = await readFile(resolved, 'utf8').catch((e: Error) => fail(`can't read ${file}: ${e.message}`));
  const heading = HEADING.exec(html);
  if (!heading) fail(`${file} has no Project page hero's heading (<h1 class="page-title">): give a built Project page`);
  const h1 = parseHTML(`<!DOCTYPE html><html><body>${heading[0]}</body></html>`).document.querySelector('h1')!;
  const name = (h1.querySelector('svg')?.getAttribute('aria-label') ?? h1.textContent ?? '').trim();
  return { file: resolved, html, name };
}

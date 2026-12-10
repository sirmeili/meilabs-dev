// The wordmark helper: checks Wordmark candidates against the build's own
// Wordmark rules (src/projects/wordmark.ts), for `/project-page`'s Wordmark
// step. Prints JSON, one entry per candidate, in the order given:
//
//   node .claude/skills/project-page/helper/wordmark.ts <candidate.svg>... [--private-repo owner/name]
//
//   [{ "file": "<as given>", "errors": [{ "rule", "message" }], "warnings": [...] }]
//
// Errors are what would fail the build (invalid-wordmark, unsafe-wordmark,
// and with --private-repo, private-repo-leak); warnings what it only warns
// about (wordmark-fixed-colours). Exit 1 on a bad argument or an unreadable
// file; a candidate that breaks the rules still exits 0.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { wordmarkSvgFindings } from '../../../../src/projects/wordmark.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'private-repo': { type: 'string' },
  },
});
if (positionals.length === 0) fail('usage: wordmark.ts <candidate.svg>... [--private-repo owner/name]');

const project = values['private-repo'] ? { private: true, repo: values['private-repo'] } : { private: false, repo: '' };

const results = [];
for (const file of positionals) {
  const svg = await readFile(file, 'utf8').catch((e: Error) => fail(`can't read ${file}: ${e.message}`));
  results.push({ file, ...wordmarkSvgFindings({ svg, where: file }, project) });
}

console.log(JSON.stringify(results, null, 2));

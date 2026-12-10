// The handoff helper: turns a Handoff's milestone table into the `gh` script
// the Owner runs in the Project's repo, for `/project-page`'s Handoff step.
// Prints the script:
//
//   node .claude/skills/project-page/helper/handoff.ts --repo owner/name <table.json>
//
//   table.json, in creation order:
//   [{ "title": "M1 Server core", "state": "closed" | "open", "issues": [6, 7] }, ...]
//
// The script creates each milestone in table order, assigns its issues, closes
// a closed one only after its issues are assigned, prints one line per
// milestone ("M1 Server core → #3 (closed, 2 issues)") and stops on the first
// failure. It only writes the script: it never runs `gh` itself.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

interface Milestone {
  title: string;
  state: 'closed' | 'open';
  issues: number[];
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** `text` as one shell word. */
const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

function script(repo: string, table: Milestone[]): string {
  const lines = [
    '#!/usr/bin/env bash',
    `# Creates ${repo}'s milestones in order and assigns their issues.`,
    'set -euo pipefail',
    `R=${quoted(repo)}`,
    '',
    'milestone() { # milestone <state> <title> <issue>...',
    '  local state=$1 title=$2',
    '  shift 2',
    '  local n',
    '  n=$(gh api -X POST "repos/$R/milestones" -f title="$title" --jq .number)',
    '  for i in "$@"; do gh api -X PATCH "repos/$R/issues/$i" -F milestone="$n" --silent; done',
    '  if [ "$state" = closed ]; then gh api -X PATCH "repos/$R/milestones/$n" -f state=closed --silent; fi',
    '  echo "$title → #$n ($state, $# issues)"',
    '}',
    '',
    ...table.map((m) => ['milestone', m.state, quoted(m.title), ...m.issues].join(' ')),
  ];
  return `${lines.join('\n')}\n`;
}

const { values, positionals } = parseArgs({ options: { repo: { type: 'string' } }, allowPositionals: true });
if (!values.repo) fail('usage: handoff.ts --repo owner/name <table.json>');
if (positionals.length !== 1) fail('usage: handoff.ts --repo owner/name <table.json>');

const table = JSON.parse(await readFile(positionals[0], 'utf8')) as Milestone[];
process.stdout.write(script(values.repo, table));

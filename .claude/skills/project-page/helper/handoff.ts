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
//
// It refuses (exit 1, the reason on stderr) a table that isn't a list of such
// rows, an open milestone before a closed one (closed ones are created first,
// since their creation order is the Build log's order), a title twice, or an
// issue in two milestones.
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

const isMilestone = (row: unknown): row is Milestone => {
  const r = row as Partial<Milestone> | null;
  return (
    typeof r === 'object' &&
    r !== null &&
    typeof r.title === 'string' &&
    r.title.trim() !== '' &&
    (r.state === 'closed' || r.state === 'open') &&
    Array.isArray(r.issues) &&
    r.issues.every((i) => Number.isInteger(i) && i > 0)
  );
};

/** The table, or the reason it can't be turned into a script. */
function readTable(data: unknown): Milestone[] {
  if (!Array.isArray(data)) fail('the milestone table must be a list of {title, state, issues} rows');
  const titles = new Set<string>();
  const issueIn = new Map<number, string>();
  let openSeen: string | undefined;
  data.forEach((row, at) => {
    if (!isMilestone(row)) {
      fail(`row ${at + 1} must be {title, state: "closed" | "open", issues: [issue numbers]}: ${JSON.stringify(row)}`);
    }
    if (titles.has(row.title)) fail(`${row.title} is in the table twice`);
    titles.add(row.title);
    if (row.state === 'open') openSeen ??= row.title;
    else if (openSeen) fail(`${row.title} is closed but comes after open ${openSeen}: closed milestones go first`);
    for (const issue of row.issues) {
      const other = issueIn.get(issue);
      if (other) fail(`#${issue} is in both ${other} and ${row.title}`);
      issueIn.set(issue, row.title);
    }
  });
  return data;
}

const USAGE = 'usage: handoff.ts --repo owner/name <table.json>';
const { values, positionals } = parseArgs({ options: { repo: { type: 'string' } }, allowPositionals: true });
if (positionals.length !== 1) fail(USAGE);
if (!values.repo || !/^[\w.-]+\/[\w.-]+$/.test(values.repo)) fail(`--repo must be owner/name. ${USAGE}`);

let data: unknown;
try {
  data = JSON.parse(await readFile(positionals[0], 'utf8'));
} catch (e) {
  fail(`can't read the milestone table ${positionals[0]}: ${(e as Error).message}`);
}
process.stdout.write(script(values.repo, readTable(data)));

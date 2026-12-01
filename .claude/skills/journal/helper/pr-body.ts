// Prints the PR body for the batch checked out (a journal/ branch), for
// `/journal pr`:
//
//   node .claude/skills/journal/helper/pr-body.ts
//
// Each run is one commit on the batch whose message carries that run's part
// of the body between two marker lines:
//
//   <!-- journal:pr-body -->
//   ...
//   <!-- /journal:pr-body -->
//
// The body is "## Entries in this batch" (each Entry the batch adds or
// changes, and whether it's shown on the site when merged or stays hidden, as it is now),
// then every run's part, oldest first. Commits with no part (a publish in
// `/journal pr`, a fix) add nothing. Main is origin's main when there's an
// origin, the local main otherwise.
import { spawnSync } from 'node:child_process';
import { parse as parseYaml } from 'yaml';

function git(...args: string[]): string {
  const run = spawnSync('git', args, { encoding: 'utf8' });
  if (run.status !== 0) {
    console.error(`git ${args.join(' ')} failed: ${run.stderr.trim()}`);
    process.exit(1);
  }
  return run.stdout;
}

const START = '<!-- journal:pr-body -->';
const END = '<!-- /journal:pr-body -->';

const main = git('remote').split('\n').includes('origin') ? 'origin/main' : 'main';

/** Each part between the markers in a commit message, trimmed. */
function parts(message: string): string[] {
  const found: string[] = [];
  const re = new RegExp(`^${START}$([\\s\\S]*?)^${END}$`, 'gm');
  for (const [, part] of message.matchAll(re)) found.push(part.trim());
  return found;
}

/** "hidden (stays a draft)" or "shown on the site when merged", from the Entry's frontmatter at HEAD. */
function state(file: string): string {
  const text = git('show', `HEAD:${file}`);
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const data = parseYaml(front) as { draft?: unknown } | null;
  return data?.draft === true ? 'hidden (stays a draft)' : 'shown on the site when merged (`draft: false`)';
}

const entries = git('diff', '--name-only', '--diff-filter=d', `${main}...HEAD`, '--', 'entries/')
  .split('\n')
  .filter((f) => f.endsWith('.md'))
  .sort();

const sections: string[] = [];
if (entries.length) {
  sections.push(['## Entries in this batch', '', ...entries.map((f) => `- \`${f}\`: ${state(f)}`)].join('\n'));
}
const messages = git('log', '--reverse', '--format=%B%x00', `${main}..HEAD`).split('\0');
for (const message of messages) sections.push(...parts(message));

process.stdout.write(`${sections.join('\n\n')}\n`);

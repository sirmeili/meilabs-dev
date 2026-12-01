// Prints the path, relative to the content root, of a new Entry's file:
// entries/<date>-<slug>.md, the slug drawn from the title the Owner confirmed.
//
//   node .claude/skills/journal/helper/entry-path.ts --date 2026-11-20 --title "First light" [--content-root .]
//
// An Entry's slug is its id and page address whatever its date, so a slug any
// Entry already uses gets a suffix: -2, -3, ...
// Exits non-zero, with the reason on stderr, on a bad date or a title with no
// letters or digits in it.
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parseEntryFilename } from '../../../../src/entries/files.ts';

const MAX_SLUG = 60;

/** Lowercase words of the title joined by "-", cut at a word boundary to MAX_SLUG characters. */
function slugOf(title: string): string {
  const words = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let slug = '';
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > MAX_SLUG) break;
    slug = next;
  }
  return slug || (words[0] ?? '').slice(0, MAX_SLUG);
}

async function takenSlugs(contentRoot: string): Promise<Set<string>> {
  let files: string[] = [];
  try {
    files = await readdir(path.join(contentRoot, 'entries'));
  } catch {
    // No entries folder yet: nothing is taken.
  }
  return new Set(files.flatMap((f) => parseEntryFilename(f)?.slug ?? []));
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    date: { type: 'string' },
    title: { type: 'string' },
    'content-root': { type: 'string', default: process.cwd() },
  },
});
const { date, title } = values;
if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(`--date must be YYYY-MM-DD, got "${date ?? ''}"`);
if (!title) fail('--title is required');

const base = slugOf(title);
if (!base) fail(`can't make a slug from the title "${title}": it has no letters or digits`);

const taken = await takenSlugs(values['content-root']);
let slug = base;
for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

console.log(`entries/${date}-${slug}.md`);

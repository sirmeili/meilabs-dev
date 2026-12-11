// The 3D Mockup Viewer manifest helper: writes the Handoff's 3D Mockup
// Viewer manifest item, for `/project-page`'s Surfaces and Custom sections
// steps, when the Project's repo has a model but no manifest for it. Prints
// JSON:
//
//   node .claude/skills/project-page/helper/mockup-viewer-manifest.ts --name <Name> --repo owner/name --number <n> --clone <dir> <manifests.json>
//
//   { "section": "## <n>. 3D Mockup Viewer manifest\n...", "acceptance": ["- [ ] ...", ...] }
//
//   one more numbered section for the Project page's Handoff, and its
//   acceptance items; or, when that Handoff was already given:
//
//   node .claude/skills/project-page/helper/mockup-viewer-manifest.ts --name <Name> --repo owner/name --alone --clone <dir> <manifests.json>
//
//   { "title": "<Name>'s 3D Mockup Viewer manifest", "body": "## What\n..." }
//
//   a second Handoff holding only the manifests.
//
//   manifests.json, one entry per model:
//   [{ "path": "hardware/case/manifest.json", "manifest": { "name": ..., "parts": [...] } }, ...]
//
// `path` is where the manifest goes, from the repo's root. Each part's paths
// are relative to the manifest's folder, as 3D Mockup Viewer reads them.
//
// It refuses (exit 1, the reason on stderr) a list that isn't such entries, a
// path that isn't a relative `.json` path inside the repo or is given twice, a
// manifest with no parts, a part with no `id` or the same `id` as another, a
// part path that's absolute, a URL or outside the repo, and a part the clone
// can't draw: one whose `file` isn't there and whose `scad.file` isn't either.
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

interface Draft {
  path: string;
  manifest: Record<string, unknown>;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Whether `file`, relative to the folder `from` (the repo's root by default),
 * is a path inside the repo: not absolute, not a URL, and not climbing out.
 */
function insideRepo(file: string, from = '.'): boolean {
  if (path.posix.isAbsolute(file) || /^[a-z][\w+.-]*:/i.test(file)) return false;
  const inRepo = path.posix.normalize(path.posix.join(from, file));
  return inRepo !== '..' && !inRepo.startsWith('../');
}

const there = (file: string) => access(file).then(() => true, () => false);

/** The drafts, or the reason one can't go in a Handoff. */
async function readDrafts(data: unknown, clone: string): Promise<Draft[]> {
  if (!Array.isArray(data) || data.length === 0) fail('the manifests must be a list of {path, manifest} entries, at least one');
  const paths = new Set<string>();
  for (const [at, entry] of data.entries()) {
    const where = `entry ${at + 1}`;
    if (!isObject(entry) || !isText(entry.path) || !isObject(entry.manifest)) {
      fail(`${where} must be {path, manifest}: ${JSON.stringify(entry)}`);
    }
    const file = entry.path;
    if (!insideRepo(file) || !file.endsWith('.json')) fail(`${where}'s path ${file} must be a .json path from the repo's root, inside it`);
    if (paths.has(file)) fail(`${file} is in the list twice`);
    paths.add(file);

    const parts = entry.manifest.parts;
    if (!Array.isArray(parts) || parts.length === 0) fail(`${file} has no parts: a manifest lists its parts as "parts": [...]`);
    const folder = path.join(clone, path.posix.dirname(file));
    const ids = new Set<string>();
    for (const [n, part] of parts.entries()) {
      if (!isObject(part) || !isText(part.id)) fail(`${file}'s part ${n + 1} has no "id"`);
      const id = part.id;
      if (ids.has(id)) fail(`${file} has the part id ${id} twice`);
      ids.add(id);
      const scad = isObject(part.scad) ? part.scad.file : undefined;
      const files = [part.file, scad].filter(isText);
      if (files.length === 0) fail(`${file}'s part ${id} names no "file" or "scad": { "file" }`);
      for (const f of files) if (!insideRepo(f, path.posix.dirname(file))) fail(`${file}'s part ${id} names ${f}: a part's paths are relative to the manifest's folder`);
      const drawable = await Promise.all(files.map((f) => there(path.join(folder, f))));
      if (!drawable.some(Boolean)) fail(`${file}'s part ${id} names ${files.join(' and ')}, and none is in the repo`);
    }
  }
  return data as Draft[];
}

const fence = (draft: Draft) => ['```json', JSON.stringify(draft.manifest, null, 2), '```'];

/** The manifest section, numbered `number`, and its acceptance items. */
function section(name: string, number: number, drafts: Draft[]) {
  const one = drafts.length === 1;
  const lines = one
    ? [
        `## ${number}. 3D Mockup Viewer manifest`,
        '',
        `${name}'s Project page can show its 3D model as a Model view: a live model a Visitor can turn, in place of its screenshot. meilabs.dev reads the model from a 3D Mockup Viewer manifest on this repo's \`main\`. Add it as \`${drafts[0]!.path}\`:`,
        '',
        ...fence(drafts[0]!),
        '',
        "Each part's paths are relative to the manifest's folder, and each part's files are already in this repo.",
      ]
    : [
        `## ${number}. 3D Mockup Viewer manifests`,
        '',
        `${name}'s Project page can show its 3D models as Model views: live models a Visitor can turn, in place of their screenshots. meilabs.dev reads each model from a 3D Mockup Viewer manifest on this repo's \`main\`. Add them:`,
        '',
        ...drafts.flatMap((d) => [`\`${d.path}\`:`, '', ...fence(d), '']),
        "Each part's paths are relative to its manifest's folder, and each part's files are already in this repo.",
      ];
  return {
    section: lines.join('\n'),
    acceptance: drafts.map((d) => `- [ ] ${name} has its 3D Mockup Viewer manifest at \`${d.path}\``),
  };
}

/** A second Handoff holding only the manifests, in the Handoff template's shape. */
function alone(name: string, repo: string, drafts: Draft[]) {
  const item = section(name, 1, drafts);
  const body = [
    '## What',
    '',
    `The 3D Mockup Viewer ${drafts.length === 1 ? 'manifest' : 'manifests'} ${name} (\`${repo}\`) needs for its Project page on meilabs.dev. meilabs.dev never changes another repo, so the Owner does this here: work through it in this repo, or hand it to a session here.`,
    '',
    item.section,
    '',
    '## Acceptance criteria',
    '',
    ...item.acceptance,
    `- [ ] Merged on ${name}'s default branch`,
    '',
    '---',
    '_Generated by [Claude Code](https://claude.ai/code)_',
    '',
  ].join('\n');
  return { title: `${name}'s 3D Mockup Viewer ${drafts.length === 1 ? 'manifest' : 'manifests'}`, body };
}

const USAGE = 'usage: mockup-viewer-manifest.ts --name <Name> --repo owner/name (--number <n> | --alone) --clone <dir> <manifests.json>';
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' },
    repo: { type: 'string' },
    number: { type: 'string' },
    alone: { type: 'boolean', default: false },
    clone: { type: 'string' },
  },
});
if (positionals.length !== 1 || !isText(values.name) || !values.clone) fail(USAGE);
if (!values.repo || !/^[\w.-]+\/[\w.-]+$/.test(values.repo)) fail(`--repo must be owner/name. ${USAGE}`);
const number = Number(values.number);
if (values.alone === (values.number !== undefined)) fail(`give one of --number <n> and --alone. ${USAGE}`);
if (!values.alone && !(Number.isInteger(number) && number > 0)) fail(`--number must be the section's number in the Handoff. ${USAGE}`);

let data: unknown;
try {
  data = JSON.parse(await readFile(positionals[0]!, 'utf8'));
} catch (e) {
  fail(`can't read the manifests ${positionals[0]}: ${(e as Error).message}`);
}
const drafts = await readDrafts(data, path.resolve(values.clone));
const out = values.alone ? alone(values.name, values.repo, drafts) : section(values.name, number, drafts);
console.log(JSON.stringify(out, null, 2));

// The check helper: what a Project's Handoff and page are missing, for
// `/project-page`'s read step. Prints JSON:
//
//   node .claude/skills/project-page/helper/check.ts <id> [--repo owner/name] [--content-root .]
//
//   {
//     "id": "<id>",
//     "repo": "owner/name",
//     "stub": true | false,              projects/<id>.yaml exists
//     "private": true | false | null,    GitHub's visibility, or the Stub's `private: true`; null when neither says
//     "unreadable": "<why>",             only when the repo can't be read
//     "handoff": {"missing": [...]} | null,   null when the repo can't be read
//     "page": {"missing": [...]}
//   }
//
// Handoff items, in this order: meilabs-file, milestones, roadmap, stats,
// agents-note. Page parts, in this order: tagline, chips, links, spec, steps,
// surfaces, screenshots, sketch, wordmark, bench. A page part is missing when
// the Stub's `page:` block doesn't write it, or names an image for it that
// isn't in the image folder.
//
// The repo is read only through the site's GitHub source (src/github/), set
// up as the build sets it up (src/config.ts); with the live source and no
// GITHUB_TOKEN, the `gh` login's token is used. The Stub and its images are
// read from the content root's working tree. A Stub names its repo; with no
// Stub, --repo must.
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parse as parseYaml } from 'yaml';
import { readBuildConfig } from '../../../../src/config.ts';
import { useGhLoginToken } from '../../../../src/github/gh-login.ts';
import { createGitHubSource, RepoUnreadableError, type GitHubSource } from '../../../../src/github/index.ts';
import { MEILABS_FILE, mergeStub, STUB_FOLDERS, stubFile } from '../../../../src/projects/model.ts';

const HANDOFF_ITEMS = ['meilabs-file', 'milestones', 'roadmap', 'stats', 'agents-note'] as const;
const PAGE_PARTS = ['tagline', 'chips', 'links', 'spec', 'steps', 'surfaces', 'screenshots', 'sketch', 'wordmark', 'bench'] as const;

type Fields = Record<string, unknown>;

/** How to tell whether each of `names` is there. */
type Checks<Name extends string> = Record<Name, () => boolean | Promise<boolean>>;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const asFields = (data: unknown): Fields => (data && typeof data === 'object' && !Array.isArray(data) ? (data as Fields) : {});
const listed = (value: unknown): Fields[] => (Array.isArray(value) ? value.map(asFields) : []);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** The names whose check fails, in order. */
async function missing<Name extends string>(names: readonly Name[], checks: Checks<Name>): Promise<Name[]> {
  const out: Name[] = [];
  for (const name of names) if (!(await checks[name]())) out.push(name);
  return out;
}

/** The Stub's fields, or null when there's no Stub. */
async function readStub(contentRoot: string, id: string): Promise<Fields | null> {
  const file = stubFile(id);
  let text: string;
  try {
    text = await readFile(path.join(contentRoot, file), 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
  try {
    return asFields(parseYaml(text));
  } catch (e) {
    fail(`${file} isn't valid YAML: ${(e as Error).message}`);
  }
}

/** A heading naming meilabs.dev, as the note in a repo's AGENTS.md starts ("### meilabs.dev"). */
const AGENTS_NOTE = /^#{1,6}\s+meilabs\.dev\s*$/im;

/**
 * The Handoff items the repo lacks. `roadmap:` and `stats:` are read from the
 * meilabs file with the Stub merged over it, as the build reads them. The
 * milestones are there when GitHub has any, or when a written `build-log:` or
 * `history:` stands in for them. Throws RepoUnreadableError.
 */
async function missingHandoff(github: GitHubSource, repo: string, stub: Fields | null): Promise<string[]> {
  const text = await github.readFile(repo, MEILABS_FILE);
  let file: Fields = {};
  try {
    file = text === null ? {} : asFields(parseYaml(text));
  } catch {
    // A broken meilabs file is the build's to report; here it writes nothing.
  }
  const fields = mergeStub(file, stub ?? {});
  const written = (key: string) => fields[key] !== undefined && fields[key] !== null;
  return missing(HANDOFF_ITEMS, {
    'meilabs-file': () => text !== null,
    milestones: async () => written('build-log') || written('history') || (await github.listMilestones(repo)).length > 0,
    roadmap: () => written('roadmap'),
    stats: () => listed(fields.stats).length > 0,
    'agents-note': async () => AGENTS_NOTE.test((await github.readFile(repo, 'AGENTS.md')) ?? ''),
  });
}

/** The page parts the Stub's `page:` block doesn't write, or names an image for that isn't in the image folder. */
async function missingPage(contentRoot: string, id: string, stub: Fields | null): Promise<string[]> {
  const page = asFields(stub?.page);
  const folder = path.join(contentRoot, STUB_FOLDERS.project, id);
  const imageThere = async (file: unknown) => isText(file) && (await access(path.join(folder, file)).then(() => true, () => false));
  const allThere = async (files: unknown[]) => (await Promise.all(files.map(imageThere))).every(Boolean);

  const surfaces = listed(page.surfaces);
  const sketch = asFields(page.sketch);
  const bench = asFields(page.bench);
  return missing(PAGE_PARTS, {
    tagline: () => isText(page.tagline) && isText(page.kicker),
    chips: () => listed(page.chips).length > 0,
    links: () => listed(page.links).length > 0,
    spec: () => listed(page.spec).length > 0,
    steps: () => listed(page.steps).length > 0,
    surfaces: () => surfaces.length > 0,
    screenshots: async () => surfaces.length > 0 && (await allThere(surfaces.map((s) => asFields(s.screenshot).image))),
    sketch: async () =>
      listed(sketch.screenshots).length > 0 && (await allThere([sketch.image, ...listed(sketch.screenshots).map((s) => s.image)])),
    wordmark: () => imageThere(page.wordmark),
    bench: () => isText(bench.quote) && isText(bench.paragraph),
  });
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    repo: { type: 'string' },
    'content-root': { type: 'string', default: process.cwd() },
  },
});
const id = positionals[0];
if (!id || positionals.length > 1) fail('usage: check.ts <id> [--repo owner/name] [--content-root .]');

const env = { ...process.env };
useGhLoginToken(env);
const github = createGitHubSource(readBuildConfig(env).github);
const contentRoot = path.resolve(values['content-root']);

const stub = await readStub(contentRoot, id);
const repo = isText(stub?.repo) ? stub.repo : values.repo;
if (!repo) fail(`there's no ${stubFile(id)} to name the repo: pass --repo owner/name`);

const out: Fields = { id, repo, stub: stub !== null, private: stub?.private === true ? true : null };
try {
  const visibility = await github.getVisibility(repo);
  out.private = stub?.private === true || visibility === 'private';
  out.handoff = { missing: await missingHandoff(github, repo, stub) };
} catch (e) {
  if (!(e instanceof RepoUnreadableError)) throw e;
  out.unreadable = e.message;
  out.handoff = null;
}
out.page = { missing: await missingPage(contentRoot, id, stub) };

console.log(JSON.stringify(out, null, 2));

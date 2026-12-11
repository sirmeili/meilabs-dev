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
//     "page": {"missing": [...], "custom": [{"heading", "anchor", "layout"}, ...]}
//   }
//
// Handoff items, in this order: meilabs-file, milestones, roadmap, stats,
// agents-note. Page parts, in this order: tagline, chips, links, spec, steps,
// surfaces, screenshots, sketch, wordmark, bench. A page part is missing when
// the Stub's `page:` block doesn't write it, or names an image for it that
// isn't in the image folder. A Surface left without a screenshot is the
// Owner's choice: `screenshots` is missing only when there are Surfaces and
// none has one. With no screenshots there's no Sketch, so `sketch` is missing
// only once there's a screenshot. `bench` needs its quote, paragraph and
// featured Decision records.
//
// `page.custom` lists the Stub's Custom sections in Stub order, each with its
// heading, its anchor on the page (the name a later run calls it by) and its
// layout; `[]` with none or no Stub. Custom sections are never missing. A
// `custom:` the build would reject is still listed from what's there: a
// section whose heading isn't text has `heading` and `anchor` null, and its
// `layout` is as written (even one the build doesn't know), or null when it
// isn't text. `npm run check:content` reports the error.
//
// Exit 1, with a message, on a bad argument or a Stub that isn't valid YAML.
//
// The repo is read only through the site's GitHub source (src/github/), set
// up as the build sets it up (src/config.ts); with the live source and no
// GITHUB_TOKEN, the `gh` login's token is used. The Stub and its images are
// read from the content root's working tree. A Stub names its repo; with no
// Stub, --repo must.
import { access } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parse as parseYaml } from 'yaml';
import { readBuildConfig } from '../../../../src/config.ts';
import { useGhLoginToken } from '../../../../src/github/gh-login.ts';
import { createGitHubSource, RepoUnreadableError, type GitHubSource } from '../../../../src/github/index.ts';
import { MEILABS_FILE, mergeStub, STUB_FOLDERS, stubFile } from '../../../../src/projects/model.ts';
import { customSectionId } from '../../../../src/projects/page.ts';
import { fieldsOf, readStub, StubUnreadableError, type Fields } from './stub.ts';

const HANDOFF_ITEMS = ['meilabs-file', 'milestones', 'roadmap', 'stats', 'agents-note'] as const;
const PAGE_PARTS = ['tagline', 'chips', 'links', 'spec', 'steps', 'surfaces', 'screenshots', 'sketch', 'wordmark', 'bench'] as const;

/** How to tell whether each of `names` is there. */
type Checks<Name extends string> = Record<Name, () => boolean | Promise<boolean>>;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** A YAML list's entries, each a mapping's fields; anything else has none. */
const entriesOf = (value: unknown): Fields[] => (Array.isArray(value) ? value.map(fieldsOf) : []);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** The names whose check fails, in order. */
async function missing<Name extends string>(names: readonly Name[], checks: Checks<Name>): Promise<Name[]> {
  const out: Name[] = [];
  for (const name of names) if (!(await checks[name]())) out.push(name);
  return out;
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
    file = text === null ? {} : fieldsOf(parseYaml(text));
  } catch {
    // A broken meilabs file is the build's to report; here it writes nothing.
  }
  const fields = mergeStub(file, stub ?? {});
  const written = (key: string) => fields[key] !== undefined && fields[key] !== null;
  return missing(HANDOFF_ITEMS, {
    'meilabs-file': () => text !== null,
    milestones: async () => written('build-log') || written('history') || (await github.listMilestones(repo)).length > 0,
    roadmap: () => written('roadmap'),
    stats: () => entriesOf(fields.stats).length > 0,
    'agents-note': async () => AGENTS_NOTE.test((await github.readFile(repo, 'AGENTS.md')) ?? ''),
  });
}

/** The page parts the Stub's `page:` block doesn't write, or names an image for that isn't in the image folder. */
async function missingPage(contentRoot: string, id: string, stub: Fields | null): Promise<string[]> {
  const page = fieldsOf(stub?.page);
  const folder = path.join(contentRoot, STUB_FOLDERS.project, id);
  const imageThere = async (file: unknown) => isText(file) && (await access(path.join(folder, file)).then(() => true, () => false));
  const allThere = async (files: unknown[]) => (await Promise.all(files.map(imageThere))).every(Boolean);
  const anyThere = async (files: unknown[]) => (await Promise.all(files.map(imageThere))).some(Boolean);

  const surfaces = entriesOf(page.surfaces);
  const screenshots = surfaces.map((s) => fieldsOf(s.screenshot).image).filter((image) => image !== undefined);
  const sketch = fieldsOf(page.sketch);
  const sketchScreenshots = entriesOf(sketch.screenshots);
  const bench = fieldsOf(page.bench);
  return missing(PAGE_PARTS, {
    tagline: () => isText(page.tagline) && isText(page.kicker),
    chips: () => entriesOf(page.chips).length > 0,
    links: () => entriesOf(page.links).length > 0,
    spec: () => entriesOf(page.spec).length > 0,
    steps: () => entriesOf(page.steps).length > 0,
    surfaces: () => surfaces.length > 0,
    screenshots: async () => (surfaces.length === 0 || screenshots.length > 0) && (await allThere(screenshots)),
    sketch: async () =>
      page.sketch === undefined
        ? !(await anyThere(screenshots))
        : sketchScreenshots.length > 0 && (await allThere([sketch.image, ...sketchScreenshots.map((s) => s.image)])),
    wordmark: () => imageThere(page.wordmark),
    bench: () => isText(bench.quote) && isText(bench.paragraph) && Array.isArray(bench.featured) && bench.featured.length > 0,
  });
}

/**
 * A Custom section as the read step lists it. `heading` and `anchor` are null
 * when the heading isn't text; `layout` is as written, null when it isn't text.
 */
interface CustomSectionEntry {
  heading: string | null;
  anchor: string | null;
  layout: string | null;
}

/** The Stub's Custom sections, in Stub order, each by heading, anchor (as the page makes it) and layout, from what's there. */
function customSections(stub: Fields | null): CustomSectionEntry[] {
  return entriesOf(fieldsOf(stub?.page).custom).map((section) => {
    const heading = isText(section.heading) ? section.heading : null;
    return {
      heading,
      anchor: heading === null ? null : customSectionId(heading),
      layout: isText(section.layout) ? section.layout : null,
    };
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

let stub: Fields | null;
try {
  stub = await readStub(contentRoot, id);
} catch (e) {
  if (e instanceof StubUnreadableError) fail(e.message);
  throw e;
}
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
out.page = { missing: await missingPage(contentRoot, id, stub), custom: customSections(stub) };

console.log(JSON.stringify(out, null, 2));

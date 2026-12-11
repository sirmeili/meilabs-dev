// The Custom section images helper: which images in the Project's image
// folder a change to its Custom sections leaves unnamed, for `/project-page`'s
// `custom` steps. It answers two questions, each as JSON:
//
// Removing a section (the remove step), asked before the section is taken out:
//
//   node .claude/skills/project-page/helper/custom-images.ts <id> <anchor> [--content-root .]
//
//   {
//     "heading": "Rendered with it",
//     "anchor": "custom-rendered-with-it",
//     "delete": ["projects/<id>/robot.png"],      named by the section and no other field: delete with it
//     "keep": [{"image": "projects/<id>/web.png", "namedBy": ["page.surfaces[0].screenshot.image"]}]
//   }
//
// Updating a section (the update step), asked once the edit is in the Stub,
// with each image file the edit took out of an `image:` field:
//
//   node .claude/skills/project-page/helper/custom-images.ts <id> --dropped <file>... [--content-root .]
//
//   {
//     "delete": ["projects/<id>/robot.png"],      no field in the edited Stub names it
//     "keep": [{"image": "projects/<id>/web.png", "namedBy": [...]}]
//   }
//
// An image is named by exactly the fields the build's missing-image rule reads
// (src/projects/page.ts pageImages): every `image:` in the `page:` block,
// wherever it sits, and the hero's `wordmark:`. Text that only mentions a file
// name (alt text, a caption, a URL) doesn't name it. `delete` lists only files
// that are in the image folder. The Stub must be one the build accepts: run
// `npm run check:content` first. Exit 1, with a message, on a bad argument, no
// Stub, an unknown anchor, or a Stub that isn't valid YAML or the build would
// reject.
import { access } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { imageFolder } from '../../../../src/projects/images.ts';
import { stubFile } from '../../../../src/projects/model.ts';
import { customImages, customSectionId, pageBlock, pageImages, type ProjectPage } from '../../../../src/projects/page.ts';
import { readStub, StubUnreadableError, type Fields } from './stub.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dropped: { type: 'boolean', default: false },
    'content-root': { type: 'string', default: process.cwd() },
  },
});
const USAGE = 'usage: custom-images.ts <id> <anchor> | <id> --dropped <file>... [--content-root .]';
const [id, ...rest] = positionals;
if (!id || rest.length === 0 || (!values.dropped && rest.length > 1)) fail(USAGE);
const contentRoot = path.resolve(values['content-root']);

let stub: Fields | null;
try {
  stub = await readStub(contentRoot, id);
} catch (e) {
  if (e instanceof StubUnreadableError) fail(e.message);
  throw e;
}
if (stub === null) fail(`there's no ${stubFile(id)}`);
const parsed = pageBlock.safeParse(stub.page ?? {});
if (!parsed.success) fail(`${stubFile(id)}'s page: block isn't one the build accepts: run npm run check:content and fix it first`);
const page = parsed.data;
const folder = imageFolder(id);
const inImageFolder = (file: string) => access(path.join(contentRoot, folder, file)).then(() => true, () => false);

/**
 * Sorts `files`: each one a field of `page` still names is kept, with those
 * fields; each other one is deleted, when it's in the image folder.
 */
async function sortImages(files: string[], page: ProjectPage) {
  const named = pageImages(page);
  const toDelete: string[] = [];
  const keep: { image: string; namedBy: string[] }[] = [];
  for (const file of new Set(files)) {
    const namedBy = named.filter((n) => n.file === file).map(({ field }) => field);
    if (namedBy.length > 0) keep.push({ image: `${folder}${file}`, namedBy });
    else if (await inImageFolder(file)) toDelete.push(`${folder}${file}`);
  }
  return { delete: toDelete, keep };
}

if (values.dropped) {
  console.log(JSON.stringify(await sortImages(rest, page), null, 2));
} else {
  const anchor = rest[0]!;
  const index = page.custom.findIndex((section) => customSectionId(section.heading) === anchor);
  if (index === -1) {
    const anchors = page.custom.map((section) => customSectionId(section.heading));
    fail(`no Custom section in ${stubFile(id)} has the anchor ${anchor}; its anchors: ${anchors.join(', ') || 'none'}`);
  }
  const section = page.custom[index]!;
  const sectionFiles = customImages({ ...page, custom: [section] }).map(({ file }) => file);
  // The page with the section's items gone, every other field where it was, so the fields that still name an image keep their paths.
  const withoutItems: ProjectPage = { ...page, custom: page.custom.map((s, i) => (i === index ? { ...s, items: [] } : s)) };
  console.log(JSON.stringify({ heading: section.heading, anchor, ...(await sortImages(sectionFiles, withoutItems)) }, null, 2));
}

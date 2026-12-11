// The Custom section images helper: what removing one Custom section does to
// the Project's image folder, for `/project-page`'s `custom` remove step.
// Prints JSON:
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
// An image is named by exactly the fields the build's missing-image rule reads
// (src/projects/page.ts pageImages): every `image:` in the `page:` block,
// wherever it sits, and the hero's `wordmark:`. Text that only mentions a file
// name (alt text, a caption, a URL) doesn't name it. `delete` lists only files
// that are in the image folder. The Stub must be one the build accepts: run
// `npm run check:content` first.
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parse as parseYaml } from 'yaml';
import { imageFolder } from '../../../../src/projects/images.ts';
import { stubFile } from '../../../../src/projects/model.ts';
import { customSectionId, pageBlock, pageImages } from '../../../../src/projects/page.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'content-root': { type: 'string', default: process.cwd() } },
});
const [id, anchor] = positionals;
if (!id || !anchor || positionals.length > 2) fail('usage: custom-images.ts <id> <anchor> [--content-root .]');
const contentRoot = path.resolve(values['content-root']);

let text: string;
try {
  text = await readFile(path.join(contentRoot, stubFile(id)), 'utf8');
} catch (e) {
  if ((e as NodeJS.ErrnoException).code === 'ENOENT') fail(`there's no ${stubFile(id)}`);
  throw e;
}
const stub = parseYaml(text) as { page?: unknown } | null;
const parsed = pageBlock.safeParse(stub?.page ?? {});
if (!parsed.success) fail(`${stubFile(id)}'s page: block isn't one the build accepts: run npm run check:content and fix it first`);
const page = parsed.data;

const index = page.custom.findIndex((section) => customSectionId(section.heading) === anchor);
if (index === -1) {
  const anchors = page.custom.map((section) => customSectionId(section.heading));
  fail(`no Custom section in ${stubFile(id)} has the anchor ${anchor}; its anchors: ${anchors.join(', ') || 'none'}`);
}

const prefix = `page.custom[${index}]`;
const inSection = (field: string) => field.startsWith(`${prefix}.`) || field.startsWith(`${prefix}[`);
const named = pageImages(page);
const sectionFiles = [...new Set(named.filter(({ field }) => inSection(field)).map(({ file }) => file))];
const folder = imageFolder(id);
const there = (file: string) => access(path.join(contentRoot, folder, file)).then(() => true, () => false);

const remove: string[] = [];
const keep: { image: string; namedBy: string[] }[] = [];
for (const file of sectionFiles) {
  const namedBy = named.filter((n) => n.file === file && !inSection(n.field)).map(({ field }) => field);
  if (namedBy.length > 0) keep.push({ image: `${folder}${file}`, namedBy });
  else if (await there(file)) remove.push(`${folder}${file}`);
}

console.log(JSON.stringify({ heading: page.custom[index]!.heading, anchor, delete: remove, keep }, null, 2));

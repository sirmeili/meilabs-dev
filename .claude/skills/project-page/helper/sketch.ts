// The sketch helper: checks a drawn Sketch against the build's own Sketch
// rules (src/projects/images.ts sketchSvgFindings), and that it's drawn on the
// Sketch's frame, for `/project-page`'s Sketch step. Prints JSON:
//
//   node .claude/skills/project-page/helper/sketch.ts <sketch.svg>
//     [--private-repo owner/name]
//
//   { "file": "<as given>", "errors": [{ "rule", "message" }] }
//
// Errors are what would fail the build (sketch-fixed-colour, and with
// --private-repo, private-repo-leak), and sketch-frame: its viewBox isn't the
// frame, 0 0 1000 520 (SKETCH_FRAME), so the screenshots' boxes, placed on
// that frame, wouldn't sit over the Surfaces it draws. The build doesn't
// check the frame; the figure just comes out wrong.
//
// Runs from anywhere: the colour rule reads the site's colour variables from
// the repo's stylesheet. Exit 1 on a bad argument or an unreadable file; a
// Sketch that breaks the rules still exits 0.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { repoRoot } from '../../../../src/config.ts';
import { sketchSvgFindings } from '../../../../src/projects/images.ts';
import { SKETCH_FRAME } from '../../../../src/projects/page.ts';
import { svgDocument } from '../../../../src/projects/svg.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'private-repo': { type: 'string' } },
});
const file = positionals[0];
if (!file || positionals.length > 1) fail('usage: sketch.ts <sketch.svg> [--private-repo owner/name]');

const svg = await readFile(path.resolve(file), 'utf8').catch((e: Error) => fail(`can't read ${file}: ${e.message}`));
// The colour rule finds the site's colour variables from the working directory, as the build does.
process.chdir(repoRoot);

const project = values['private-repo'] ? { private: true, repo: values['private-repo'] } : { private: false, repo: '' };
const frame = `0 0 ${SKETCH_FRAME.width} ${SKETCH_FRAME.height}`;
const viewBox = svgDocument(svg)?.documentElement.getAttribute('viewBox')?.trim().split(/[\s,]+/).join(' ');

const errors = [
  ...(viewBox === frame
    ? []
    : [{ rule: 'sketch-frame', message: `${file} has viewBox ${viewBox === undefined ? '(none)' : `"${viewBox}"`}; draw the Sketch on the frame its screenshots' boxes are placed on: viewBox="${frame}"` }]),
  ...sketchSvgFindings({ svg, where: file }, project),
];

console.log(JSON.stringify({ file, errors }, null, 2));

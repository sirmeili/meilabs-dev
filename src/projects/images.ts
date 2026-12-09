// A Project's image folder: projects/<id>/ under the content root, beside its
// Stub. It holds every image the Stub's `page:` block names (./page.ts
// pageImages): Surface screenshots, the Sketch and its screenshots. The build
// reads them from here; nothing is fetched from GitHub at view time.
//
// This module only reads the files and checks they're there. Turning them
// into site images happens at page render (./site-images.ts), and an SVG
// meant to be inlined is read raw with readProjectImage.
import { readFileSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { DOMParser } from 'linkedom';
import type { Finding } from '../build-rules/index.ts';
import { STUB_FOLDERS, linkIntoRepo, stubFile, type Project } from './model.ts';
import { pageImages } from './page.ts';
import { isSvg } from './svg.ts';

/** The image folder as the Owner sees it, relative to the content root: "projects/<id>/". */
export const imageFolder = (projectId: string) => `${STUB_FOLDERS.project}/${projectId}/`;

const imagePath = (contentRoot: string, projectId: string, file: string) =>
  path.join(contentRoot, STUB_FOLDERS.project, projectId, file);

/** An image's bytes, as the Owner saved it. The missing-image rule has already checked it's there. */
export function readProjectImage(contentRoot: string, projectId: string, file: string): Promise<Buffer> {
  return readFile(imagePath(contentRoot, projectId, file));
}

// --- Sketch colours (#66) ---
// The properties that colour an SVG, as attributes (fill="…") or CSS (fill: …).
const COLOUR_PROPS = 'fill|stroke|stop-color|flood-color|lighting-color|color';
const COLOUR_ATTR = new RegExp(`(?<![\\w-])(?:${COLOUR_PROPS})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'gi');
const COLOUR_CSS = new RegExp(`(?<![\\w-])(?:${COLOUR_PROPS})\\s*:\\s*([^;"'}<>]+)`, 'gi');
/** Values that follow the theme, or colour nothing. A site colour variable is checked on its own. */
const THEMED = [/^(?:currentcolor|none|inherit|transparent|context-fill|context-stroke)$/i, /^url\(#[\w-]+\)$/];
const VARIABLE = /^var\((--[\w-]+)\)$/;

/**
 * The stylesheet that defines the site's colour variables. Astro builds from
 * the repo root, so it's found from the working directory: repoRoot
 * (src/config.ts) points inside the build output in a page's bundled code.
 */
const SITE_STYLESHEET = 'src/styles/global.css';
/** A custom property's value that is a colour: a hex colour, a colour function or another variable. */
const COLOUR_VALUE = /^(?:#[\da-f]{3,8}\b|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(|var\(--)/i;

let siteColours: Set<string> | undefined;

/** The site's colour variables ("--text-primary", …): the custom properties its stylesheet sets to a colour. */
function siteColourVariables(): Set<string> {
  siteColours ??= new Set(
    [...readFileSync(path.resolve(SITE_STYLESHEET), 'utf8').matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)]
      .filter(([, , value]) => COLOUR_VALUE.test(value.trim()))
      .map(([, name]) => name),
  );
  return siteColours;
}

/** The fixed colour values an SVG colours with: anything not currentColor, a site colour variable or none. */
function fixedColours(svg: string): string[] {
  const values = [
    ...[...svg.matchAll(COLOUR_ATTR)].map((m) => m[1] ?? m[2]),
    ...[...svg.matchAll(COLOUR_CSS)].map((m) => m[1]),
  ].map((v) => v.replace(/!important/i, '').trim());
  const themed = (v: string) => {
    const variable = VARIABLE.exec(v)?.[1];
    return variable ? siteColourVariables().has(variable) : THEMED.some((ok) => ok.test(v));
  };
  return [...new Set(values.filter((v) => !themed(v)))];
}

/** The shapes an SVG fills black by default unless it, or a group around it, sets a fill. */
const FILLED_SHAPES = 'path, rect, circle, ellipse, polygon, polyline, text';
/** Where a shape's fill paints nothing. */
const UNPAINTED = 'clipPath, mask';

/**
 * The kinds of shape ("<path>") in an SVG that get no fill from themselves,
 * a group around them or a <style> rule, so they'd be filled black whatever
 * the theme.
 */
function unfilledShapes(svg: string): string[] {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const fillRules = [...doc.querySelectorAll('style')].flatMap((style) =>
    [...(style.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^}]*)\}/g)]
      .filter(([, , body]) => /(?:^|;)\s*fill\s*:/i.test(body))
      .map(([, selector]) => selector.trim()),
  );
  const matchesRule = (el: Element) =>
    fillRules.some((selector) => {
      try {
        return el.matches(selector);
      } catch {
        return false;
      }
    });
  const setsFill = (el: Element) =>
    (el.hasAttribute('fill') && el.getAttribute('fill')!.trim() !== 'inherit') ||
    /(?:^|;)\s*fill\s*:/i.test(el.getAttribute('style') ?? '') ||
    matchesRule(el);
  const filled = (el: Element | null): boolean => !!el && (setsFill(el) || filled(el.parentElement));
  const unfilled = [...doc.querySelectorAll(FILLED_SHAPES)].filter((shape) => !shape.closest(UNPAINTED) && !filled(shape));
  return [...new Set(unfilled.map((shape) => `<${shape.localName}>`))];
}

// --- SVGs the page inlines: the Sketch (#66) and the Wordmark (#82) ---

/** An SVG a page inlines, read for its rules, with where its findings say it is. */
interface InlinedSvg {
  svg: string;
  /** The Stub, the field and the file: "projects/<id>.yaml: page.sketch.image: projects/<id>/sketch.svg". */
  where: string;
}

/** The SVG a page: field names, if it's in the image folder. A missing one is left to the missing-image rule. */
async function readInlinedSvg(contentRoot: string, project: Project, field: string, file: string | undefined): Promise<InlinedSvg | undefined> {
  if (!file) return undefined;
  const svg = (await readProjectImage(contentRoot, project.id, file).catch(() => undefined))?.toString('utf8');
  return svg === undefined ? undefined : { svg, where: `${stubFile(project.id)}: ${field}: ${imageFolder(project.id)}${file}` };
}

/** A private Project's inlined SVG may not link into its repo, since the page inlines it (private-repo-leak). */
function privateRepoLeak(project: Project, { svg, where }: InlinedSvg): Finding[] {
  return project.private && linkIntoRepo(svg, project.repo)
    ? [{ rule: 'private-repo-leak', message: `${where} links into the private repo ${project.repo}, and the page inlines it` }]
    : [];
}

/**
 * The Sketch's rules. It may colour only with currentColor or the site's
 * colour variables, and every shape it fills must say so, so it follows the
 * theme (sketch-fixed-colour). A private Project's Sketch may not link into
 * the repo either (private-repo-leak).
 */
export async function sketchFindings(contentRoot: string, project: Project): Promise<Finding[]> {
  const sketch = await readInlinedSvg(contentRoot, project, 'page.sketch.image', project.page?.sketch?.image);
  if (!sketch) return [];
  const { svg, where } = sketch;
  const findings: Finding[] = [];
  const fixed = fixedColours(svg);
  if (fixed.length > 0) {
    findings.push({
      rule: 'sketch-fixed-colour',
      message: `${where} colours with fixed values (${fixed.join(', ')}); use currentColor or the site's colour variables, such as var(--text-primary), so it follows the theme`,
    });
  }
  const unfilled = unfilledShapes(svg);
  if (unfilled.length > 0) {
    findings.push({
      rule: 'sketch-fixed-colour',
      message: `${where} has shapes with no fill (${unfilled.join(', ')}), which are filled black whatever the theme; set fill (none, currentColor or a site colour variable) on them or a group around them`,
    });
  }
  findings.push(...privateRepoLeak(project, sketch));
  return findings;
}

/**
 * The Wordmark's rules (#82). The hero inlines it, so it must be an SVG
 * inside, not only by name (invalid-wordmark).
 */
export async function wordmarkFindings(contentRoot: string, project: Project): Promise<Finding[]> {
  const wordmark = await readInlinedSvg(contentRoot, project, 'page.wordmark', project.page?.wordmark);
  if (!wordmark) return [];
  if (!isSvg(wordmark.svg)) {
    return [{ rule: 'invalid-wordmark', message: `${wordmark.where} isn't an SVG (its root element must be <svg>), so the hero can't inline it` }];
  }
  return [];
}

/**
 * The missing-image rule: every image a Project's `page:` block names must be
 * in its image folder. Names the Stub, the field and the file.
 */
export async function missingImages(contentRoot: string, project: Project): Promise<Finding[]> {
  if (!project.page) return [];
  const present = new Set(
    await readdir(path.join(contentRoot, STUB_FOLDERS.project, project.id)).catch(() => [] as string[]),
  );
  return pageImages(project.page)
    .filter(({ file }) => !present.has(file))
    .map(({ field, file }) => ({
      rule: 'missing-image',
      message: `${stubFile(project.id)}: ${field}: ${file} isn't in the Project's image folder, ${imageFolder(project.id)}`,
    }));
}

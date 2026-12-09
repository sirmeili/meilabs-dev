// A Project's image folder: projects/<id>/ under the content root, beside its
// Stub. It holds every image the Stub's `page:` block names (./page.ts
// pageImages): Surface screenshots, the Sketch and its screenshots, and the
// Wordmark. The build
// reads them from here; nothing is fetched from GitHub at view time.
//
// This module only reads the files and checks they're there. Turning them
// into site images happens at page render (./site-images.ts), and an SVG
// meant to be inlined is read raw with readProjectImage. The rules on what an
// inlined SVG may hold are here; reading its markup is ./svg.ts.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { Finding } from '../build-rules/index.ts';
import { STUB_FOLDERS, linkIntoRepo, stubFile, type Project } from './model.ts';
import { pageImages } from './page.ts';
import { animatedLinks, elementsNamed, eventAttributes, fixedColours, followsTheme, isSvg, outsideLinks, prefixIds, unfilledShapes } from './svg.ts';
import { WORDMARK_ID_PREFIX } from './wordmark.ts';

/** The image folder as the Owner sees it, relative to the content root: "projects/<id>/". */
export const imageFolder = (projectId: string) => `${STUB_FOLDERS.project}/${projectId}/`;

const imagePath = (contentRoot: string, projectId: string, file: string) =>
  path.join(contentRoot, STUB_FOLDERS.project, projectId, file);

/** An image's bytes, as the Owner saved it. The missing-image rule has already checked it's there. */
export function readProjectImage(contentRoot: string, projectId: string, file: string): Promise<Buffer> {
  return readFile(imagePath(contentRoot, projectId, file));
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
 * inside, not only by name (invalid-wordmark), may hold nothing that reaches
 * beyond it (unsafe-wordmark), and a private Project's may not link into the
 * repo, as its Sketch may not (private-repo-leak).
 */
export async function wordmarkFindings(contentRoot: string, project: Project): Promise<Finding[]> {
  const wordmark = await readInlinedSvg(contentRoot, project, 'page.wordmark', project.page?.wordmark);
  if (!wordmark) return [];
  if (!isSvg(wordmark.svg)) {
    return [{ rule: 'invalid-wordmark', message: `${wordmark.where} isn't an SVG (its root element must be <svg>), so the hero can't inline it` }];
  }
  return [...unsafeWordmark(wordmark), ...privateRepoLeak(project, wordmark)];
}

/**
 * What an inlined Wordmark may not hold (#83), since it becomes part of the
 * page: a <style> element, whose rules aren't scoped to it; a <script>, an
 * on… event attribute or a <foreignObject>, which would run code or put
 * other markup on the page; or a link to anything but its own ids, which the
 * page would load or follow (unsafe-wordmark).
 */
function unsafeWordmark({ svg, where }: InlinedSvg): Finding[] {
  const findings: Finding[] = [];
  if (elementsNamed(svg, ['style']).length > 0) {
    findings.push({
      rule: 'unsafe-wordmark',
      message: `${where} has a <style> element, whose rules would restyle every SVG on the page; colour with fill, stroke or style attributes instead`,
    });
  }
  const active = [...elementsNamed(svg, ['script']), ...eventAttributes(svg)];
  if (active.length > 0) {
    findings.push({
      rule: 'unsafe-wordmark',
      message: `${where} has ${active.join(', ')}, which would run on the page; a Wordmark may only draw, so remove it`,
    });
  }
  const animated = animatedLinks(svg);
  if (animated.length > 0) {
    findings.push({
      rule: 'unsafe-wordmark',
      message: `${where} has ${animated.join(', ')}, animating a link or an event attribute, which could make it run code or link outside itself on the page; a Wordmark may only draw, so remove it`,
    });
  }
  if (elementsNamed(svg, ['foreignObject']).length > 0) {
    findings.push({
      rule: 'unsafe-wordmark',
      message: `${where} has a <foreignObject>, which would put its HTML on the page; draw the name with SVG shapes or <text> instead`,
    });
  }
  // Checked as the page inlines it, ids prefixed: a reference the prefix misses names no id it has.
  const links = outsideLinks(prefixIds(svg, WORDMARK_ID_PREFIX));
  if (links.length > 0) {
    findings.push({
      rule: 'unsafe-wordmark',
      message: `${where} links outside itself (${links.join(', ')}), which the page would load or follow; link only to its own ids ("#…"), and draw anything else into the SVG`,
    });
  }
  return findings;
}

/**
 * The Wordmark's warnings (#84). Unlike a Sketch, it may use fixed brand
 * colours, but if none of its colours follows the theme it may vanish on one
 * of them (wordmark-fixed-colours). A warning, not an error: a logo that
 * already works on both backgrounds is fine.
 */
export async function wordmarkWarnings(contentRoot: string, project: Project): Promise<Finding[]> {
  const wordmark = await readInlinedSvg(contentRoot, project, 'page.wordmark', project.page?.wordmark);
  if (!wordmark || !isSvg(wordmark.svg) || followsTheme(wordmark.svg)) return [];
  return [{
    rule: 'wordmark-fixed-colours',
    message: `${wordmark.where} has no colour that follows the theme, so it may vanish on the light or dark theme; colour its neutral parts with currentColor, a site colour variable such as var(--text-primary), or light-dark()`,
  }];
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

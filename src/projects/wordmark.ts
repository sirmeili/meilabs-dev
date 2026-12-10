// The Wordmark (#82): a Project's name drawn as its own branding, an SVG in
// its image folder that the Project page's hero inlines in its <h1> in place
// of the plain name. Here are its markup for the hero and its build rules.
import type { Finding } from '../build-rules/index.ts';
import { privateRepoLeak, readInlinedSvg, type InlinedSvg } from './images.ts';
import type { Project } from './model.ts';
import {
  animatedLinks,
  asNamedImage,
  aspectRatio,
  elementsNamed,
  eventAttributes,
  followsTheme,
  inlineSvg,
  outsideLinks,
  prefixIds,
  svgDocument,
} from './svg.ts';

/** What the Wordmark's ids are prefixed with, so they can't clash with the Sketch's or the page's other SVGs. */
export const WORDMARK_ID_PREFIX = 'wordmark-';

/**
 * The Wordmark as markup for the hero's heading: inlined, its ids prefixed,
 * named for the Project (whatever the SVG says), with its proportions for
 * the site's CSS to size it by (.wordmark in src/styles/project-page.css).
 */
export function wordmarkMarkup(svg: string, projectName: string): string {
  const ratio = aspectRatio(svg);
  return asNamedImage(prefixIds(inlineSvg(svg), WORDMARK_ID_PREFIX), {
    label: projectName,
    className: 'wordmark',
    style: ratio ? `--wordmark-ratio: ${Number(ratio.toFixed(4))}` : undefined,
  });
}

/**
 * The Wordmark's rules. The hero inlines it, so it must be an SVG inside,
 * not only by name (invalid-wordmark), may hold nothing that reaches beyond
 * it (unsafe-wordmark), and a private Project's may not link into the repo,
 * as its Sketch may not (private-repo-leak): errors (#82, #83). Unlike a
 * Sketch, it may use fixed brand colours, but if none of its colours follows
 * the theme it may vanish on one of them (wordmark-fixed-colours): a
 * warning, since a logo that already works on both backgrounds is fine (#84).
 */
export async function wordmarkFindings(contentRoot: string, project: Project): Promise<{ errors: Finding[]; warnings: Finding[] }> {
  const wordmark = await readInlinedSvg(contentRoot, project, 'page.wordmark', project.page?.wordmark);
  return wordmark ? wordmarkSvgFindings(wordmark, project) : { errors: [], warnings: [] };
}

/**
 * The Wordmark's rules (above) for one SVG, wherever it is: the build's
 * Wordmark, or a candidate /project-page checks before the Owner sees it.
 * Only the Project's repo and whether it's private matter.
 */
export function wordmarkSvgFindings(wordmark: InlinedSvg, project: Pick<Project, 'private' | 'repo'>): { errors: Finding[]; warnings: Finding[] } {
  // Read as the page inlines it, ids prefixed, so a reference the prefix misses names no id it has.
  const doc = svgDocument(prefixIds(wordmark.svg, WORDMARK_ID_PREFIX));
  if (!doc) {
    return {
      errors: [{ rule: 'invalid-wordmark', message: `${wordmark.where} isn't an SVG (its root element must be <svg>), so the hero can't inline it` }],
      warnings: [],
    };
  }
  return {
    errors: [...unsafeWordmark(wordmark.where, doc), ...privateRepoLeak(project, wordmark)],
    warnings: followsTheme(wordmark.svg) ? [] : [themeWarning(wordmark)],
  };
}

/**
 * What an inlined Wordmark may not hold (#83), since it becomes part of the
 * page, each with why and what to do instead (unsafe-wordmark). Each check
 * gives what it found, as the message names it.
 */
const UNSAFE: { found: (doc: Document) => string[]; why: string }[] = [
  {
    found: (doc) => elementsNamed(doc, 'style'),
    why: "whose rules would restyle every SVG on the page; colour with fill, stroke or style attributes instead",
  },
  {
    found: (doc) => [...elementsNamed(doc, 'script'), ...eventAttributes(doc)],
    why: 'which would run on the page; a Wordmark may only draw, so remove it',
  },
  {
    found: animatedLinks,
    why: 'animating a link or an event attribute, which could make it run code or link outside itself on the page; a Wordmark may only draw, so remove it',
  },
  {
    found: (doc) => elementsNamed(doc, 'foreignObject'),
    why: 'which would put its HTML on the page; draw the name with SVG shapes or <text> instead',
  },
];

function unsafeWordmark(where: string, doc: Document): Finding[] {
  const findings = UNSAFE.flatMap(({ found, why }) => {
    const items = found(doc);
    return items.length > 0 ? [`${where} has ${items.join(', ')}, ${why}`] : [];
  });
  const links = outsideLinks(doc);
  if (links.length > 0) {
    findings.push(
      `${where} links outside itself (${links.join(', ')}), which the page would load or follow; link only to its own ids ("#…"), and draw anything else into the SVG`,
    );
  }
  return findings.map((message) => ({ rule: 'unsafe-wordmark', message }));
}

function themeWarning({ where }: InlinedSvg): Finding {
  return {
    rule: 'wordmark-fixed-colours',
    message: `${where} has no colour that follows the theme, so it may vanish on the light or dark theme; colour its neutral parts with currentColor, a site colour variable such as var(--text-primary), or light-dark()`,
  };
}

// Reading the SVGs a Project page inlines: the Sketch and the Wordmark, from
// the Project's image folder (./images.ts). Inlined, an SVG's markup becomes
// part of the page, so the page's CSS reaches it and it follows the theme.
//
// This module only reads markup: it cleans and rewrites it for inlining, and
// finds what an SVG colours with and holds. The rules on what an inlined SVG
// may hold, which read it with these, are the Sketch's in ./images.ts and the
// Wordmark's in ./wordmark.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DOMParser } from 'linkedom';

/** The SVG as markup to inline: no XML prolog, doctype, comments or scripts. */
export function inlineSvg(svg: string): string {
  return svg
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .trim();
}

/** The SVG parsed, as the build reads it to check it. */
export function parseSvg(svg: string): Document {
  return new DOMParser().parseFromString(svg, 'image/svg+xml') as unknown as Document;
}

/** The file parsed, if it's an SVG: its root element is <svg>. */
export function svgDocument(svg: string): Document | undefined {
  if (!/^<svg[\s>]/i.test(inlineSvg(svg))) return undefined;
  try {
    const doc = parseSvg(svg);
    return doc.documentElement?.localName === 'svg' ? doc : undefined;
  } catch {
    return undefined;
  }
}

/** The root <svg …> start tag. */
const ROOT = /<svg\b[^>]*>/i;

/** An attribute's value in a start tag. */
const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined);

/** A quote in a url(), as written in markup: ' or ", or one as an entity, as inside an attribute quoted the same way. */
const URL_QUOTE = `["']|&quot;|&apos;|&#0*3[49];|&#x0*2[27];`;
/** url(#…), spaced or quoted any of those ways. */
const OWN_URL = new RegExp(`url\\(\\s*(${URL_QUOTE})?\\s*#([^\\s)"'&]+)\\s*\\1\\s*\\)`, 'gi');

/**
 * Every id in the SVG, and every reference to one (url(#…), href="#…" and
 * xlink:href="#…", spaced or quoted any way), with the prefix put in front,
 * so they can't clash with another SVG's on the same page. A reference
 * written some other way is left as it is, and then names no id the SVG has
 * (outsideLinks, below).
 */
export function prefixIds(svg: string, prefix: string): string {
  return svg
    .replace(/(\sid\s*=\s*)(["'])([^"']*)\2/gi, (_, at, q, id) => `${at}${q}${prefix}${id}${q}`)
    .replace(OWN_URL, (_, q = '', id) => `url(${q}#${prefix}${id}${q})`)
    .replace(/(\s(?:xlink:)?href\s*=\s*)(["'])\s*#([^"'\s]*)\s*\2/gi, (_, at, q, id) => `${at}${q}#${prefix}${id}${q}`);
}

/** The SVG's width over its height, from its viewBox, else its width and height. */
export function aspectRatio(svg: string): number | undefined {
  const tag = ROOT.exec(svg)?.[0] ?? '';
  const box = attribute(tag, 'viewBox')?.trim().split(/[\s,]+/).map(Number);
  const [w, h] = box?.length === 4 ? box.slice(2) : [attribute(tag, 'width'), attribute(tag, 'height')].map((v) => parseFloat(v ?? ''));
  return w > 0 && h > 0 ? w / h : undefined;
}

const escapeAttribute = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * The SVG's root as one image named `label` for assistive tech, whatever it
 * said itself, with the given class and style. role="img" makes its insides,
 * <text> included, presentational, so only the label is read.
 */
export function asNamedImage(svg: string, { label, className, style }: { label: string; className: string; style?: string }): string {
  return svg.replace(ROOT, (tag) => {
    // The SVG's own class and style are kept, after the site's: read from the tag parsed, so entities are decoded once and escaped once.
    const root = parseSvg(`${tag}</svg>`).documentElement;
    const own = (name: string) => root?.getAttribute(name) || undefined;
    const classes = [className, own('class')].filter(Boolean).map((v) => escapeAttribute(v!)).join(' ');
    const styles = [style, own('style')].filter(Boolean).map((v) => escapeAttribute(v!)).join('; ');
    const kept = tag.replace(/\s(?:role|class|style|aria-[\w-]+)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '').replace(/^<svg\b/i, '');
    const added = [`class="${classes}"`, 'role="img"', `aria-label="${escapeAttribute(label)}"`, ...(styles ? [`style="${styles}"`] : [])].join(' ');
    return `<svg ${added}${kept}`;
  });
}

// --- Colours (#66) ---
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

/** Every colour value an SVG sets, as an attribute or in CSS. */
const colourValues = (svg: string): string[] =>
  [
    ...[...svg.matchAll(COLOUR_ATTR)].map((m) => m[1] ?? m[2]),
    ...[...svg.matchAll(COLOUR_CSS)].map((m) => m[1]),
  ].map((v) => v.replace(/!important/i, '').trim());

/**
 * Whether any colour in an SVG follows the theme: currentColor, a site colour
 * variable or light-dark(), anywhere in a value (#84). none, transparent and
 * the like colour nothing, so they don't count.
 */
export function followsTheme(svg: string): boolean {
  return colourValues(svg).some(
    (v) =>
      /\bcurrentcolor\b/i.test(v) ||
      /\blight-dark\(/i.test(v) ||
      [...v.matchAll(/var\(\s*(--[\w-]+)/g)].some(([, name]) => siteColourVariables().has(name)),
  );
}

/** The fixed colour values an SVG colours with: anything not currentColor, a site colour variable or none. */
export function fixedColours(svg: string): string[] {
  const values = colourValues(svg);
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
export function unfilledShapes(svg: string): string[] {
  const doc = parseSvg(svg);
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

// --- What an inlined SVG holds (#83), read from it parsed ---

const allElements = (doc: Document) => [...doc.querySelectorAll('*')];

/** The elements of the given name the SVG has, whatever their case, each once, as written: ["<foreignObject>"]. */
export function elementsNamed(doc: Document, name: string): string[] {
  const found = allElements(doc).filter((el) => el.localName.toLowerCase() === name.toLowerCase());
  return [...new Set(found.map((el) => `<${el.localName}>`))];
}

/** The event-handler attributes (onclick, onload, …) on the SVG's elements, each once. */
export function eventAttributes(doc: Document): string[] {
  const names = allElements(doc).flatMap((el) => [...el.attributes].map((a) => a.name.toLowerCase()));
  return [...new Set(names.filter((name) => /^on/.test(name)))];
}

/** The SMIL elements that change another attribute's value over time. */
const ANIMATIONS = new Set(['set', 'animate', 'animatetransform', 'animatemotion', 'animatecolor']);

/**
 * The animations in the SVG that set an href, an xlink:href or an on… event
 * attribute, each once, as written: '<set attributeName="href">'.
 */
export function animatedLinks(doc: Document): string[] {
  const found = allElements(doc)
    .filter((el) => ANIMATIONS.has(el.localName.toLowerCase()))
    .map((el) => [el.localName, (el.getAttribute('attributeName') ?? '').trim()])
    .filter(([, name]) => /^(?:(?:xlink:)?href|on.*)$/i.test(name));
  return [...new Set(found.map(([el, name]) => `<${el} attributeName="${name}">`))];
}

/** What an attribute links to: an href's value, or every url(…) in any other value (fill="url(#shade)", style="stroke: url(…)"). */
function linkTargets({ name, value }: Attr): string[] {
  if (/^(?:xlink:)?href$/i.test(name)) return [value.trim()];
  return [...value.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)].map(([, , target]) => target.trim());
}

/**
 * The links in the SVG to anything but its own ids ("#ring"): hrefs,
 * xlink:hrefs and url()s in any attribute, style included, to another
 * address or to an id the SVG doesn't have, which inlined would be the
 * page's. Each once, by element and attribute: "<image xlink:href>",
 * "<text style>". Not the URLs themselves, which may be a private repo's.
 */
export function outsideLinks(doc: Document): string[] {
  const elements = allElements(doc);
  const ids = new Set(elements.map((el) => el.getAttribute('id')).filter((id) => id !== null));
  const own = (target: string) => target.startsWith('#') && ids.has(target.slice(1));
  const links = elements.flatMap((el) =>
    [...el.attributes].filter((a) => !linkTargets(a).every(own)).map((a) => `<${el.localName} ${a.name}>`),
  );
  return [...new Set(links)];
}

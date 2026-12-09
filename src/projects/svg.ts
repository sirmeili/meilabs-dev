// Reading the SVGs a Project page inlines: the Sketch and the Wordmark, from
// the Project's image folder (./images.ts). Inlined, an SVG's markup becomes
// part of the page, so the page's CSS reaches it and it follows the theme.
//
// This module only reads and rewrites markup. The rules on what an inlined
// SVG may hold are in ./images.ts, which reads it with these.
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

/** Whether the file is an SVG: its root element is <svg>. */
export function isSvg(svg: string): boolean {
  if (!/^<svg[\s>]/i.test(inlineSvg(svg))) return false;
  try {
    return parseSvg(svg).documentElement?.localName === 'svg';
  } catch {
    return false;
  }
}

/** The root <svg …> start tag. */
const ROOT = /<svg\b[^>]*>/i;

/** An attribute's value in a start tag. */
const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined);

/**
 * Every id in the SVG, and every reference to one (url(#…), href="#…" and
 * xlink:href="#…"), with the prefix put in front, so they can't clash with
 * another SVG's on the same page.
 */
export function prefixIds(svg: string, prefix: string): string {
  return svg
    .replace(/(\sid\s*=\s*)(["'])([^"']*)\2/gi, (_, at, q, id) => `${at}${q}${prefix}${id}${q}`)
    .replace(/url\(\s*(["']?)#([^)"'\s]+)\1\s*\)/gi, (_, q, id) => `url(${q}#${prefix}${id}${q})`)
    .replace(/(\s(?:xlink:)?href\s*=\s*)(["'])#([^"']*)\2/gi, (_, at, q, id) => `${at}${q}#${prefix}${id}${q}`);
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
    // The SVG's own class and style are kept, as written, after the site's.
    const classes = [escapeAttribute(className), attribute(tag, 'class')?.replace(/"/g, '&quot;')].filter(Boolean).join(' ');
    const styles = [style && escapeAttribute(style), attribute(tag, 'style')?.replace(/"/g, '&quot;')].filter(Boolean).join('; ');
    const kept = tag.replace(/\s(?:role|class|style|aria-[\w-]+)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '').replace(/^<svg\b/i, '');
    const added = [`class="${classes}"`, 'role="img"', `aria-label="${escapeAttribute(label)}"`, ...(styles ? [`style="${styles}"`] : [])].join(' ');
    return `<svg ${added}${kept}`;
  });
}

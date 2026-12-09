// The Wordmark (#82): a Project's name drawn as its own branding, an SVG in
// its image folder that the Project page's hero inlines in its <h1> in place
// of the plain name. The rules on what it may hold are in ./images.ts.
import { asNamedImage, aspectRatio, inlineSvg, prefixIds } from './svg.ts';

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

// The Stub's `page:` block: how a Project page is presented. Presentation
// lives in the Stub in meilabs.dev; facts live in the repo's meilabs file
// (./model.ts). Only Projects take it; a Prototype Stub with `page:` fails
// the build (./load.ts).
//
// One part per section of the page. Each later section adds its own fields
// under its own heading here, and its own component under
// src/components/project-page/.
import { z } from 'astro/zod';

const text = z.string().trim().min(1);
const url = z.url({ protocol: /^https?$/ });
/** A spec sheet row: "Runs on", "Raspberry Pi 5". */
const specRow = z.strictObject({ key: text, value: text });
/** A link with its label. */
const labelledLink = z.strictObject({ label: text, url });

/** How far along a part, Milestone or Roadmap item is. "Shipped" is reserved for a Project's status. */
export const PART_STATES = ['Built', 'In progress', 'Planned'] as const;
export type PartState = (typeof PART_STATES)[number];

// --- Hero (#63) ---
const hero = {
  /** The small line above the name. Defaults to "PROJECT". */
  kicker: text.optional(),
  /** One line under the name. `*words*` are emphasised. */
  tagline: text.optional(),
  /** The Project's parts and how far along each is. */
  chips: z.array(z.strictObject({ name: text, state: z.enum(PART_STATES) })).default([]),
  /** Buttons after the repo's. */
  links: z.array(labelledLink).default([]),
};

// --- Written sections (#64) ---
const written = {
  /** The spec sheet: key facts, as key and value rows. */
  spec: z.array(specRow).default([]),
  /** How it works: numbered steps, each with a title, body and footer label. */
  steps: z.array(z.strictObject({ title: text, body: text, footer: text })).default([]),
  /** Bench notes' text: a short quote and a paragraph on how the agents built it. Its stats are facts, in the meilabs file (./model.ts). */
  bench: z
    .strictObject({
      quote: text.optional(),
      paragraph: text.optional(),
      /**
       * The Decision records to list, by number, in this order (#68). Without
       * it, the four newest. A number with no record fails the build (./load.ts).
       */
      featured: z.array(z.number().int().positive()).optional(),
    })
    .default({}),
};

// --- Images (#65) ---
// Every image the block names is a file in the Project's image folder,
// projects/<id>/ beside the Stub (./images.ts). Name it with `image:`, so the
// build can find every one (pageImages below) and fail on a missing file.

/** A file name in the image folder: no folders, a web image extension. */
export const imageFile = z
  .string()
  .regex(/^[\w-][\w.-]*\.(png|jpe?g|webp|avif|gif|svg)$/i, 'must be a file name in the Project’s image folder, such as kiosk.png');

/** An SVG file in the image folder, for a page to inline. */
const svgFile = imageFile.regex(/\.svg$/i, { error: (issue) => `${String(issue.input)} must be an SVG file` });

/** A screenshot: one image, used in both themes, and its alt text. */
export const screenshot = z.strictObject({ image: imageFile, alt: text });

/**
 * How a Surface's screenshot is shown: in a browser window, in a phone, or
 * bare. Written in the Stub, since only the Owner knows whether a tall image
 * is a phone screen or a photo of hardware.
 */
export const frame = z.enum(['browser', 'phone']);

/**
 * `cutout: true` marks a screenshot as a Cut-out (an image with no background
 * of its own, such as a line drawing or a render on transparency): it's shown
 * with no border and no background, fitted inside its space rather than
 * cropped. Absent, the screenshot is boxed with a border and a fill. Only a
 * Surface's and the Sketch's screenshots take it, not `screenshot` itself.
 */
const cutout = z.boolean().optional();

/**
 * `model:` makes an image a Model view (#120): a path, from the Project's
 * repo root, to a 3D Mockup Viewer manifest there, such as
 * hardware/enclosure/manifest.json. The image becomes the poster, shown until
 * the live model comes into view. Written the same way for a public and a
 * private repo; ./model-views.ts works out where the page loads it from.
 * No URL, no absolute path and no `.` or `..` segment, so it stays in the repo.
 */
export const modelPath = z
  .string()
  .regex(
    /^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))[\w./-]+\.json$/,
    'must be a path to a 3D Mockup Viewer manifest in the Project’s repo, such as hardware/enclosure/manifest.json',
  );

/**
 * `model:` where a Model view can't go (#123): always an error, saying why,
 * where a bare "Unrecognized key" wouldn't.
 */
const noModel = (message: string) => z.never({ error: message }).optional();

// --- Surfaces (#65) ---

/**
 * A Surface's screenshot: in its `frame`, or with no frame and optionally a
 * Cut-out (`cutout` above) and a Model view (`model` above). A browser window
 * or phone always has a screen behind the image, so neither `cutout` nor
 * `model` can go with `frame`.
 */
const surfaceScreenshot = screenshot
  .extend({ frame: frame.optional(), cutout, model: modelPath.optional() })
  .refine((shot) => !(shot.cutout && shot.frame), {
    path: ['cutout'],
    message: 'a Cut-out can’t have a frame, since a browser window or phone has a screen behind the image',
  })
  .refine((shot) => !(shot.model && shot.frame), {
    path: ['model'],
    message: 'a Model view can’t have a frame, since a browser window or phone has a screen behind the image',
  });

const surfaces = {
  /** One card per way people use the Project. */
  surfaces: z
    .array(
      z.strictObject({
        name: text,
        /** The kind label, such as "Web app" or "Hardware". */
        kind: text,
        body: text,
        /** Its screenshot (surfaceScreenshot above). */
        screenshot: surfaceScreenshot.optional(),
        /** A note in the card's margin. */
        note: text.optional(),
        /** A mini spec sheet. */
        spec: z.array(specRow).default([]),
        link: labelledLink.optional(),
      }),
    )
    .default([]),
};

// --- Sketch (#66) ---
/** The Sketch's frame: its SVG's viewBox is 0 0 SKETCH_FRAME.width SKETCH_FRAME.height. */
export const SKETCH_FRAME = { width: 1000, height: 520 } as const;

/** Where a screenshot sits on the Sketch's frame, in frame units. */
const box = z
  .strictObject({
    x: z.number().min(0),
    y: z.number().min(0),
    w: z.number().positive(),
    h: z.number().positive(),
  })
  .refine((b) => b.x + b.w <= SKETCH_FRAME.width && b.y + b.h <= SKETCH_FRAME.height, {
    message: `must fit in the Sketch's ${SKETCH_FRAME.width}×${SKETCH_FRAME.height} frame`,
  });

/**
 * A screenshot on the Sketch, placed in its box on the frame, and optionally
 * a Cut-out (`cutout` above). Screenshots draw in list order, so a later one
 * draws over an earlier one where their boxes overlap. Never a Model view:
 * the Sketch's wipe stays still.
 */
const sketchScreenshot = screenshot.extend({
  box,
  cutout,
  model: noModel('the Sketch takes no Model view, since its wipe stays still; put the model on a Surface instead'),
});

const sketch = {
  /**
   * The hand-drawn Sketch of the Surfaces, an SVG in the image folder, and the
   * 1–3 screenshots it wipes away to, each placed in its box on the frame
   * (sketchScreenshot above).
   * The SVG colours only with currentColor or the site's colour variables
   * (./images.ts sketchFindings); the page inlines it so they follow the theme.
   */
  sketch: z
    .strictObject({
      image: svgFile,
      screenshots: z.array(sketchScreenshot).min(1).max(3),
    })
    .optional(),
};

// --- Wordmark (#82) ---
const wordmark = {
  /**
   * The Wordmark: an SVG in the image folder that draws the name as the
   * Project's own branding. The hero inlines it in place of the plain name,
   * named for the Project; everywhere else the name stays plain text.
   * Inlined, it may not hold a <style> element (colour with fill, stroke or
   * style attributes), a <script>, an on… attribute, an animation of an
   * href or on… attribute, or a <foreignObject>, and may link only to its
   * own ids, with href or url() (#83). Its rules are in ./wordmark.ts.
   */
  wordmark: svgFile.optional(),
};

// --- Custom sections (#87, spec #97) ---
// Sections the Owner names and fills, after Surfaces and before the Build
// log, in the order written. Each is a union member discriminated on
// `layout`; a new layout is one more member of customSection. The pieces
// layouts share (the image and the link) are defined once here.

/**
 * An image in a Custom section: a file in the image folder, shown bare, with
 * its alt text, an optional caption and optionally a Model view (`model`
 * above), which is bare too.
 */
const customImage = z.strictObject({ image: imageFile, alt: text, caption: text.optional(), model: modelPath.optional() });

/**
 * Where a Custom section links: an outside link with a label, or a catalog
 * item, `project: <id>` or `prototype: <id>`, shown by its name and linking
 * to its page (its label is never written; an unknown id fails the build,
 * ./load.ts).
 */
const customLink = z.union([labelledLink, z.strictObject({ project: text }), z.strictObject({ prototype: text })]);

/** One element of a card: exactly one of text (with `*emphasis*`), an image or a link. */
const cardElement = z.union(
  [
    z.strictObject({ text }),
    customImage,
    z.strictObject({ link: customLink }),
  ],
  { error: 'must be exactly one of text, an image or a link: { text }, { image, alt, caption?, model? } or { link: { label, url } | { project } | { prototype } }' },
);

/** What every Custom section has, whatever its layout. */
const customHead = {
  /** Its heading, in the section-head row; it labels the section. */
  heading: text,
  /** A short note on the right of the heading row, like the Build log's count. */
  note: text.optional(),
};

/** `cards`: a wrapping row of cards, each an ordered, non-empty list of elements. */
const cardsSection = z.strictObject({
  ...customHead,
  layout: z.literal('cards'),
  items: z.array(z.array(cardElement).min(1)).min(1),
});

/**
 * One row of a grid: exactly one of a plain-text `name` or a `link`, with an
 * optional `value` on the right. A grid takes no images, so a `model:` is
 * refused first, with its reason (the union's own message would hide it).
 */
const gridRow = z
  .looseObject({ model: noModel('a grid row takes no image, so no Model view; use a cards or prose section for it') })
  .pipe(
    z.union(
      [
        z.strictObject({ name: text, value: text.optional() }),
        z.strictObject({ link: customLink, value: text.optional() }),
      ],
      { error: 'must have exactly one of name or link, and an optional value: { name, value? } or { link: { label, url } | { project } | { prototype }, value? }' },
    ),
  );

/** `grid`: tight rows in the Build log's style, each a name or link on the left and an optional value on the right. */
const gridSection = z.strictObject({
  ...customHead,
  layout: z.literal('grid'),
  items: z.array(gridRow).min(1),
});

/** A prose image: a Custom section image that floats on its `side`, right unless the Stub says left. */
const proseImage = customImage.extend({ side: z.enum(['left', 'right']).default('right') });

/** One item of a prose section: a `text` paragraph (with `*emphasis*`) or the image. */
const proseItem = z.union([z.strictObject({ text }), proseImage], {
  error: 'must be exactly one of a text paragraph or an image: { text } or { image, alt, caption?, side?, model? }',
});

/** `prose`: paragraphs with at most one image, which the text after it wraps around. */
const proseSection = z.strictObject({
  ...customHead,
  layout: z.literal('prose'),
  items: z
    .array(proseItem)
    .min(1)
    .refine((items) => items.filter((item) => 'image' in item).length <= 1, { error: 'may hold at most one image' }),
});

export const customSection = z.discriminatedUnion('layout', [cardsSection, gridSection, proseSection]);
export type CustomSection = z.infer<typeof customSection>;
export type CardElement = z.infer<typeof cardElement>;
export type GridRow = z.infer<typeof gridRow>;
export type ProseItem = z.infer<typeof proseItem>;
export type CustomLink = z.infer<typeof customLink>;

const custom = {
  /** The Custom sections, in the order the page shows them. */
  custom: z.array(customSection).default([]),
};

export const pageBlock = z.strictObject({
  ...hero,
  ...written,
  ...surfaces,
  ...sketch,
  ...wordmark,
  ...custom,
});

export type ProjectPage = z.infer<typeof pageBlock>;

/** The page: block of a Project whose Stub writes none: every section's written part empty. */
export const NOTHING_WRITTEN: ProjectPage = pageBlock.parse({});

/** A line with `*emphasis*`, as runs of plain and emphasised text. */
export function emphasisRuns(line: string): { text: string; em: boolean }[] {
  return line
    .split(/(\*[^*]+\*)/)
    .filter((part) => part !== '')
    .map((part) => (/^\*[^*]+\*$/.test(part) ? { text: part.slice(1, -1), em: true } : { text: part, em: false }));
}

/** An image the block names, with the field it's named in ("page.surfaces[0].screenshot.image"). */
export interface NamedImage {
  field: string;
  file: string;
}

/** The fields that name an image: `image:` wherever it sits, and the hero's `wordmark:`. */
const IMAGE_FIELDS = new Set(['image', 'wordmark']);

/**
 * Every field under `value` that `pick` picks, wherever it sits, with its
 * path from `at` ("page.custom[0].items[1][2].link"). A picked field's value
 * isn't walked further.
 */
function pickFields<T>(value: unknown, at: string, pick: (key: string, v: unknown) => v is T): { field: string; value: T }[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => pickFields(v, `${at}[${i}]`, pick));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) =>
    pick(k, v) ? [{ field: `${at}.${k}`, value: v }] : pickFields(v, `${at}.${k}`, pick),
  );
}

const isImageField = (key: string, v: unknown): v is string => IMAGE_FIELDS.has(key) && typeof v === 'string';
const imagesUnder = (value: unknown, at: string): NamedImage[] =>
  pickFields(value, at, isImageField).map(({ field, value: file }) => ({ field, file }));

/** Every image the block names: each image field, wherever it sits. */
export function pageImages(page: ProjectPage): NamedImage[] {
  return imagesUnder(page, 'page');
}

/** Every image the Custom sections name, wherever it sits in them (card elements, prose items). */
export function customImages(page: ProjectPage): NamedImage[] {
  return imagesUnder(page.custom, 'page.custom');
}

/** A Model view the block names, with the field it's named in ("page.surfaces[0].screenshot.model") and its manifest's path in the repo. */
export interface NamedModel {
  field: string;
  path: string;
}

/** Every Model view the block names: each `model:` field, wherever it sits (Surfaces, Custom sections). */
export function pageModels(page: ProjectPage): NamedModel[] {
  const isModelField = (key: string, v: unknown): v is string => key === 'model' && typeof v === 'string';
  return pickFields(page, 'page', isModelField).map(({ field, value: path }) => ({ field, path }));
}

/** A link a Custom section names, with the field it's in as the Owner writes it ("page.custom[0].items[1][2].link"). */
export interface NamedLink {
  field: string;
  link: CustomLink;
}

/** Every link the Custom sections name: each `link:` field, wherever it sits in them (card elements, grid rows). */
export function customLinks(page: ProjectPage): NamedLink[] {
  const isLinkField = (key: string, v: unknown): v is CustomLink => key === 'link' && !!v && typeof v === 'object';
  return pickFields(page.custom, 'page.custom', isLinkField).map(({ field, value: link }) => ({ field, link }));
}

/** A heading as an anchor slug: "Rendered with it" is "rendered-with-it"; one with no letters or digits is "section". */
function headingSlug(heading: string): string {
  const slug = heading
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'section';
}

/**
 * A Custom section's anchor, made from its heading: "Rendered with it" is
 * "custom-rendered-with-it". The `custom-` prefix keeps it apart from every
 * id the page itself uses ("main", "build-log-title"); `duplicate-heading`
 * keeps it apart from the other Custom sections'.
 */
export function customSectionId(heading: string): string {
  return `custom-${headingSlug(heading)}`;
}

/**
 * Every fixed section title a Project page can show, by section. Each fixed
 * section's component heads it from here, and a Custom section may not be
 * headed like one of these (`duplicate-heading`), so a new fixed section adds
 * its title here.
 */
export const FIXED_SECTION_TITLES = {
  specSheet: 'Spec sheet',
  howItWorks: 'How it works',
  surfaces: 'Surfaces',
  buildLog: 'Build log',
  benchNotes: 'Bench notes',
  entries: 'Entries on this Project',
  recentCommits: 'Recent commits',
} as const;

/** A Custom section whose heading repeats a fixed section's title or an earlier Custom section's heading. */
export interface DuplicateHeading {
  /** The repeating section's index in `page.custom`. */
  index: number;
  /** The fixed title it repeats, or the index of the earlier Custom section it repeats. */
  repeats: { fixed: string } | { custom: number };
}

/**
 * Each Custom section headed like a fixed section or an earlier Custom
 * section as anchors: ignoring case, space and punctuation, so "C++"
 * repeats "C" and "Build-log" repeats "Build log".
 */
export function duplicateHeadings(page: ProjectPage): DuplicateHeading[] {
  const key = headingSlug;
  const fixed = new Map(Object.values(FIXED_SECTION_TITLES).map((title) => [key(title), title]));
  const earlier = new Map<string, number>();
  return page.custom.flatMap((section, index): DuplicateHeading[] => {
    const k = key(section.heading);
    const title = fixed.get(k);
    if (title) return [{ index, repeats: { fixed: title } }];
    const first = earlier.get(k);
    if (first !== undefined) return [{ index, repeats: { custom: first } }];
    earlier.set(k, index);
    return [];
  });
}

// The Stub's `page:` block: how a Project page is presented. Presentation
// lives in the Stub in meilabs.dev; facts live in the repo's meilabs file
// (./model.ts). Only Projects take it; a Prototype stub with `page:` fails
// the build (./load.ts).
//
// One part per section of the page. Each later section adds its own fields
// under its own heading here, and its own component under
// src/components/project-page/.
import { z } from 'astro/zod';

const text = z.string().trim().min(1);
const url = z.url({ protocol: /^https?$/ });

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
  links: z.array(z.strictObject({ label: text, url })).default([]),
};

// --- Images (#65) ---
// Every image the block names is a file in the Project's image folder,
// projects/<id>/ beside the Stub (./images.ts). Name it with `image:`, so the
// build can find every one (pageImages below) and fail on a missing file.

/** A file name in the image folder: no folders, a web image extension. */
export const imageFile = z
  .string()
  .regex(/^[\w-][\w.-]*\.(png|jpe?g|webp|avif|gif|svg)$/i, 'must be a file name in the Project’s image folder, such as kiosk.png');

/** A screenshot: one image, used in both themes, and its alt text. */
export const screenshot = z.strictObject({ image: imageFile, alt: text });

// --- Surfaces (#65) ---
const surfaces = {
  /** One card per way people use the Project. */
  surfaces: z
    .array(
      z.strictObject({
        name: text,
        /** The kind label, such as "Web app" or "Hardware". */
        kind: text,
        body: text,
        screenshot: screenshot.optional(),
        /** A note in the card's margin. */
        note: text.optional(),
        /** A mini spec sheet. */
        spec: z.array(z.strictObject({ key: text, value: text })).default([]),
        link: z.strictObject({ label: text, url }).optional(),
      }),
    )
    .default([]),
};

export const pageBlock = z.strictObject({
  ...hero,
  ...surfaces,
});

export type ProjectPage = z.infer<typeof pageBlock>;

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

/** Every image the block names: each `image:` field, wherever it sits. */
export function pageImages(page: ProjectPage): NamedImage[] {
  const walk = (value: unknown, at: string): NamedImage[] => {
    if (Array.isArray(value)) return value.flatMap((v, i) => walk(v, `${at}[${i}]`));
    if (!value || typeof value !== 'object') return [];
    return Object.entries(value).flatMap(([k, v]) =>
      k === 'image' && typeof v === 'string' ? [{ field: `${at}.${k}`, file: v }] : walk(v, `${at}.${k}`),
    );
  };
  return walk(page, 'page');
}

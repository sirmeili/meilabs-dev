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

// --- Written sections (#64) ---
const written = {
  /** The spec sheet: key facts, as key and value rows. */
  spec: z.array(z.strictObject({ key: text, value: text })).default([]),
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
  /**
   * "Rendered with it": things that use the Project. Each is a catalog item,
   * `project: <id>` or `prototype: <id>`, linking to its page (an unknown id
   * fails the build, ./load.ts), or an outside link with a label.
   */
  'rendered-with': z
    .array(
      z.union([
        z.strictObject({ project: text }),
        z.strictObject({ prototype: text }),
        z.strictObject({ label: text, url }),
      ]),
    )
    .default([]),
};

export const pageBlock = z.strictObject({
  ...hero,
  ...written,
});

export type ProjectPage = z.infer<typeof pageBlock>;

/** A line with `*emphasis*`, as runs of plain and emphasised text. */
export function emphasisRuns(line: string): { text: string; em: boolean }[] {
  return line
    .split(/(\*[^*]+\*)/)
    .filter((part) => part !== '')
    .map((part) => (/^\*[^*]+\*$/.test(part) ? { text: part.slice(1, -1), em: true } : { text: part, em: false }));
}

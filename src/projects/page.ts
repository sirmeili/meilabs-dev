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

export const pageBlock = z.strictObject({
  ...hero,
});

export type ProjectPage = z.infer<typeof pageBlock>;

/** A line with `*emphasis*`, as runs of plain and emphasised text. */
export function emphasisRuns(line: string): { text: string; em: boolean }[] {
  return line
    .split(/(\*[^*]+\*)/)
    .filter((part) => part !== '')
    .map((part) => (/^\*[^*]+\*$/.test(part) ? { text: part.slice(1, -1), em: true } : { text: part, em: false }));
}

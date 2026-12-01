// Content collections: the Zod schemas here are the content contract.
//
// Refs (`about:` and `sources:`) are only checked for shape here. Whether they
// point at something real is a build rule (src/build-rules/entries.ts), so a
// broken ref fails the build with a "[meilabs] error" line naming it.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';
import { readBuildConfig } from './config.ts';
import { ENTRY_KINDS } from './entries/model.ts';
import { parseEntryFilename } from './entries/files.ts';
import { skillsLoader } from './skills/loader.ts';
import { COURSE_KINDS, COURSE_STATUSES } from './courses/model.ts';

const { contentRoot, github } = readBuildConfig();

/** One `{<type>: <id>}` ref, e.g. `{project: widget}` or `{commit: owner/repo@sha}`. */
const ref = z.record(z.string(), z.unknown());

/**
 * Astro's glob loader, starting each sync from an empty store. Astro caches
 * loaded content between builds, and the glob loader leaves that cache alone
 * when it finds no files, so a build from a content root with no Entries would
 * otherwise publish the last build's (e.g. a fixture's).
 */
function freshGlob(options: Parameters<typeof glob>[0]): Loader {
  const inner = glob(options);
  return {
    ...inner,
    load: async (context) => {
      context.store.clear();
      await inner.load(context);
    },
  };
}

const entries = defineCollection({
  loader: freshGlob({
    pattern: '*.md',
    base: pathToFileURL(path.join(contentRoot, 'entries') + path.sep),
    // The id is the slug from the filename, so the page is /entries/<slug>/.
    generateId: ({ entry }) => parseEntryFilename(entry)?.slug ?? entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string().min(1),
    date: z.coerce.date(),
    kind: z.enum(ENTRY_KINDS),
    about: z.array(ref),
    draft: z.boolean().default(false),
    /** When it was written, if later than `date`. */
    written: z.coerce.date().optional(),
    sources: z.array(ref).default([]),
    /** Dead ends: why it stopped, for the failure banner. */
    why: z.string().optional(),
    /** Dead ends: what it taught me. */
    taught: z.string().optional(),
  }),
});

/** Skills, found through the GitHub source (src/skills/). */
const skills = defineCollection({ loader: skillsLoader(github, contentRoot) });

const courses = defineCollection({
  loader: freshGlob({
    pattern: '*.md',
    base: pathToFileURL(path.join(contentRoot, 'courses') + path.sep),
    // The id is the filename without .md, so the page is /courses/<slug>/.
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  // The body is the verdict.
  schema: z.object({
    title: z.string().min(1),
    kind: z.enum(COURSE_KINDS),
    provider: z.string().min(1),
    url: z.url(),
    status: z.enum(COURSE_STATUSES),
    started: z.coerce.date().optional(),
    finished: z.coerce.date().optional(),
    /** Track slugs; a build rule (src/build-rules/learning.ts) checks they exist. */
    tracks: z.array(z.string()).default([]),
    /** Abandoned Courses: why it stopped, for the failure banner. */
    why: z.string().optional(),
    /** Abandoned Courses: what it taught me. */
    taught: z.string().optional(),
  }),
});

// The Learning Section's Markdown, loaded only to render it: everything else
// about Tracks, Areas and Learning records (titles, dates from git, Areas,
// supersession, the build rules) comes from src/learning/files.ts.

/** Each Track's MISSION.md; id = the Track's slug. */
const missions = defineCollection({
  loader: freshGlob({
    pattern: '*/MISSION.md',
    base: pathToFileURL(path.join(contentRoot, 'learning') + path.sep),
    generateId: ({ entry }) => entry.split('/')[0],
  }),
});

/** Each Track's RESOURCES.md (teach's resources); id = the Track's slug. */
const resources = defineCollection({
  loader: freshGlob({
    pattern: '*/RESOURCES.md',
    base: pathToFileURL(path.join(contentRoot, 'learning') + path.sep),
    generateId: ({ entry }) => entry.split('/')[0],
  }),
});

/** Each Learning record; id = "<track>/<NNNN-slug>", as a `record:` ref names it. */
const learningRecords = defineCollection({
  loader: freshGlob({
    pattern: '*/learning-records/*.md',
    base: pathToFileURL(path.join(contentRoot, 'learning') + path.sep),
    generateId: ({ entry }) => entry.replace(/\/learning-records\//, '/').replace(/\.md$/, ''),
  }),
  // Checked by the build rules, so a bad value fails with a [meilabs] line.
  schema: z.object({ area: z.unknown().optional(), status: z.unknown().optional() }),
});

export const collections = { entries, courses, skills, missions, resources, learningRecords };

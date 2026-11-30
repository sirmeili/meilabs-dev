// The `skills` content collection: every Skill from ./discover.ts, with its
// history fetched and its SKILL.md rendered, so pages read them with
// getCollection/render like any other content.
import type { Loader } from 'astro/loaders';
import { z } from 'astro/zod';
import type { GitHubSourceSetting } from '../config.ts';
import { createGitHubSource } from '../github/index.ts';
import { CAME_FROM_TYPES } from './model.ts';
import { findSkills, skillCommits } from './discover.ts';

const commit = z.object({ sha: z.string(), message: z.string(), date: z.string(), url: z.string() });

export const skillSchema = z.object({
  name: z.string(),
  description: z.string(),
  home: z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('installable'),
      repo: z.string(),
      marketplace: z.string(),
      plugin: z.string(),
      version: z.string().optional(),
    }),
    z.object({ kind: z.literal('repo'), repo: z.string(), visibility: z.enum(['public', 'private']) }),
  ]),
  folder: z.string(),
  cameFrom: z.array(z.object({ type: z.enum(CAME_FROM_TYPES), id: z.string() })),
  adaptedFrom: z.object({ name: z.string(), url: z.string().optional() }).optional(),
  /** Recent commits to the Skill's folder, newest first (none for a private repo). */
  commits: z.array(commit),
});

export function skillsLoader(setting: GitHubSourceSetting, contentRoot: string): Loader {
  return {
    name: 'meilabs-skills',
    schema: skillSchema,
    load: async ({ store, parseData, renderMarkdown }) => {
      // Start empty, so no Skill from an earlier build (say, a fixture's) lingers.
      store.clear();
      const github = createGitHubSource(setting);
      // Content syncs before the build rules run; if meiskills couldn't be
      // read, the build rule (src/build-rules/skills.ts) fails the build.
      for (const skill of await findSkills({ contentRoot, github })) {
        const { id, body, ...rest } = skill;
        const data = await parseData({ id, data: { ...rest, commits: await skillCommits(github, skill) } });
        store.set({ id, data, body, rendered: await renderMarkdown(body) });
      }
    },
  };
}

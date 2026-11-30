// Finding Skills through the GitHub source.
//
// Installable Skills: every `plugins/*/skills/*/SKILL.md` of every plugin in
// meiskills' `.claude-plugin/marketplace.json`, with "Came from" and "Adapted
// from" from meiskills' own `meilabs.yaml`. Repo skills (#35) plug in here as
// another finder whose results are concatenated in `findSkills`.
//
// Results are cached per GitHub source, so the build rules and the content
// loader each read GitHub once.
import { RepoUnreadableError, type GitHubSource } from '../github/index.ts';
import {
  MEISKILLS_REPO,
  commitTitle,
  parseSkillFile,
  parseSkillsMeta,
  sortSkills,
  type Skill,
  type SkillCommit,
  type SkillMeta,
} from './model.ts';

/** How many recent commits a Skill's history shows. */
export const SKILL_HISTORY_COMMITS = 5;

interface MarketplaceFile {
  name?: unknown;
  plugins?: { name?: unknown; source?: unknown }[];
}

async function readJson(github: GitHubSource, repo: string, path: string): Promise<unknown> {
  const text = await github.readFile(repo, path);
  return text === null ? null : (JSON.parse(text) as unknown);
}

/** A meilabs.yaml's `skills:` map, by folder name. */
export async function readSkillsMeta(github: GitHubSource, repo: string): Promise<Map<string, SkillMeta>> {
  return parseSkillsMeta(await github.readFile(repo, 'meilabs.yaml'));
}

/**
 * The Installable Skills in a marketplace repo. A marketplace that can't be
 * read, or has no marketplace.json, has no Skills (fixture cases without
 * meiskills build with an empty Skills Section).
 */
export async function findInstallableSkills(github: GitHubSource, repo = MEISKILLS_REPO): Promise<Skill[]> {
  let marketplace: MarketplaceFile | null;
  try {
    marketplace = (await readJson(github, repo, '.claude-plugin/marketplace.json')) as MarketplaceFile | null;
  } catch (e) {
    if (e instanceof RepoUnreadableError) return [];
    throw e;
  }
  if (!marketplace) return [];
  const marketplaceName = typeof marketplace.name === 'string' ? marketplace.name : repo.split('/')[1];
  const meta = await readSkillsMeta(github, repo);
  const skills: Skill[] = [];
  for (const plugin of marketplace.plugins ?? []) {
    // Only plugins kept in the marketplace repo itself ("./plugins/<name>").
    if (typeof plugin.source !== 'string' || typeof plugin.name !== 'string') continue;
    const pluginDir = plugin.source.replace(/^\.\//, '').replace(/\/+$/, '');
    const manifest = (await readJson(github, repo, `${pluginDir}/.claude-plugin/plugin.json`)) as { version?: unknown } | null;
    const version = typeof manifest?.version === 'string' ? manifest.version : undefined;
    for (const id of await github.listFolders(repo, `${pluginDir}/skills`)) {
      const folder = `${pluginDir}/skills/${id}`;
      const text = await github.readFile(repo, `${folder}/SKILL.md`);
      if (text === null) continue;
      const file = parseSkillFile(text);
      const m = meta.get(id);
      skills.push({
        id,
        name: file.name ?? id,
        description: file.description ?? '',
        home: { kind: 'installable', repo, marketplace: marketplaceName, plugin: plugin.name, ...(version ? { version } : {}) },
        folder,
        cameFrom: m?.cameFrom ?? [],
        ...(m?.adaptedFrom ? { adaptedFrom: m.adaptedFrom } : {}),
        body: file.body,
      });
    }
  }
  return skills;
}

const found = new WeakMap<GitHubSource, Promise<Skill[]>>();

/** Every Skill, sorted by name. */
export function findSkills(github: GitHubSource): Promise<Skill[]> {
  let skills = found.get(github);
  if (!skills) {
    skills = findInstallableSkills(github).then(sortSkills);
    found.set(github, skills);
  }
  return skills;
}

/** Recent commits to a Skill's folder, newest first; none for a private repo. */
export async function skillCommits(github: GitHubSource, skill: Skill): Promise<SkillCommit[]> {
  if (skill.home.kind === 'repo' && skill.home.visibility === 'private') return [];
  const commits = await github.listCommits(skill.home.repo, skill.folder, { limit: SKILL_HISTORY_COMMITS });
  return commits.map((c) => ({ sha: c.sha, message: commitTitle(c.message), date: c.date, url: c.url }));
}

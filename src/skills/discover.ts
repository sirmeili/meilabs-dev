// Finding Skills through the GitHub source.
//
// Installable Skills: every `plugins/*/skills/*/SKILL.md` of every plugin in
// meiskills' `.claude-plugin/marketplace.json`, with "Came from" and "Adapted
// from" from meiskills' own `meilabs.yaml`. Repo skills: the `.claude/skills/*`
// folders listed under `skills:` in the meilabs.yaml of this repo and of every
// stubbed Project/Prototype repo (private ones are read with the read-only
// token; their SKILL.md is baked into the build, never committed).
//
// Results are cached per GitHub source, so the build rules and the content
// loader each read GitHub once.
import { RepoUnreadableError, type GitHubSource, type Visibility } from '../github/index.ts';
import { SITE_REPO } from '../config.ts';
import { stubRepos } from '../projects/load.ts';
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

/** Why a marketplace's Skills couldn't be read: the build fails rather than publish none. */
export class MarketplaceUnreadableError extends Error {
  constructor(repo: string, detail: string) {
    super(`can't read the Skills in ${repo}: ${detail}`);
    this.name = 'MarketplaceUnreadableError';
  }
}

const MARKETPLACE_FILE = '.claude-plugin/marketplace.json';

/**
 * The Installable Skills in a marketplace repo. Throws
 * MarketplaceUnreadableError when the repo can't be read or has no
 * marketplace.json: meiskills always has one, so either means something broke.
 */
export async function findInstallableSkills(github: GitHubSource, repo = MEISKILLS_REPO): Promise<Skill[]> {
  let marketplace: MarketplaceFile | null;
  try {
    marketplace = (await readJson(github, repo, MARKETPLACE_FILE)) as MarketplaceFile | null;
  } catch (e) {
    if (e instanceof RepoUnreadableError) throw new MarketplaceUnreadableError(repo, e.message);
    throw e;
  }
  if (!marketplace) throw new MarketplaceUnreadableError(repo, `it has no ${MARKETPLACE_FILE}`);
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

/** Where a repo keeps its Repo skills, one folder per skill. */
export const REPO_SKILLS_DIR = '.claude/skills';

/** A repo that may have Repo skills. */
export interface SkillRepo {
  repo: string;
  /** Its stub says `private: true` (then it's private whatever GitHub says). */
  markedPrivate?: boolean;
}

/** What one repo's `.claude/skills/` holds. */
export interface RepoSkills {
  /** The folders listed under `skills:` (and not `not-mine: true`) that have a SKILL.md. */
  skills: Skill[];
  /** Folders (e.g. ".claude/skills/x") neither listed nor marked `not-mine: true`. */
  unlisted: string[];
  /** The repo's visibility (undefined when it can't be read). */
  visibility?: Visibility;
}

/**
 * The Repo skills in one repo: the folders under `.claude/skills/` listed
 * under `skills:` in its meilabs.yaml. A repo that can't be read has none
 * here; the Projects loader reports its stub.
 */
export async function findRepoSkills(github: GitHubSource, { repo, markedPrivate = false }: SkillRepo): Promise<RepoSkills> {
  let folders: string[];
  let visibility: Visibility;
  try {
    visibility = markedPrivate ? 'private' : await github.getVisibility(repo);
    folders = await github.listFolders(repo, REPO_SKILLS_DIR);
  } catch (e) {
    if (e instanceof RepoUnreadableError) return { skills: [], unlisted: [] };
    throw e;
  }
  const meta = await readSkillsMeta(github, repo);
  const found: RepoSkills = { skills: [], unlisted: [], visibility };
  for (const id of folders) {
    const folder = `${REPO_SKILLS_DIR}/${id}`;
    const m = meta.get(id);
    if (!m) {
      found.unlisted.push(folder);
      continue;
    }
    if (m.notMine) continue;
    const text = await github.readFile(repo, `${folder}/SKILL.md`);
    if (text === null) continue;
    const file = parseSkillFile(text);
    found.skills.push({
      id,
      name: file.name ?? id,
      description: file.description ?? '',
      home: { kind: 'repo', repo, visibility },
      folder,
      cameFrom: m.cameFrom,
      ...(m.adaptedFrom ? { adaptedFrom: m.adaptedFrom } : {}),
      body: file.body,
    });
  }
  return found;
}

/** What findSkills needs: the content root (for stubs) and the GitHub source. */
export interface SkillsContext {
  contentRoot: string;
  github: GitHubSource;
}

/** The repos whose Repo skills are shown: this repo (its meilabs.yaml holds only `skills:`) and every stubbed repo. */
export async function skillRepos(contentRoot: string): Promise<SkillRepo[]> {
  const site = `${SITE_REPO.owner}/${SITE_REPO.repo}`;
  const stubbed = await stubRepos(contentRoot);
  return [{ repo: site }, ...stubbed.filter((s) => s.repo.toLowerCase() !== site.toLowerCase())];
}

export interface SkillDiscovery {
  /** Every Skill, sorted by name. */
  skills: Skill[];
  /** Repo skill folders neither listed nor marked `not-mine: true`, for the warning. */
  unlisted: { repo: string; folder: string; private: boolean }[];
  /** `meiskills-unreadable` when meiskills' Skills couldn't be read (then `skills` holds only Repo skills). */
  errors: { rule: string; message: string }[];
}

const found = new WeakMap<GitHubSource, Map<string, Promise<SkillDiscovery>>>();

/** Installable Skills and the Repo skills of every skillRepos() repo, read once per GitHub source and content root. */
export function discoverSkills({ contentRoot, github }: SkillsContext): Promise<SkillDiscovery> {
  let byRoot = found.get(github);
  if (!byRoot) found.set(github, (byRoot = new Map()));
  let discovery = byRoot.get(contentRoot);
  if (!discovery) {
    discovery = (async () => {
      const errors: SkillDiscovery['errors'] = [];
      const skills = await findInstallableSkills(github).catch((e: unknown) => {
        if (!(e instanceof MarketplaceUnreadableError)) throw e;
        errors.push({ rule: 'meiskills-unreadable', message: e.message });
        return [];
      });
      const unlisted: SkillDiscovery['unlisted'] = [];
      for (const repo of await skillRepos(contentRoot)) {
        const inRepo = await findRepoSkills(github, repo);
        skills.push(...inRepo.skills);
        unlisted.push(...inRepo.unlisted.map((folder) => ({ repo: repo.repo, folder, private: inRepo.visibility === 'private' })));
      }
      return { skills: sortSkills(skills), unlisted, errors };
    })();
    byRoot.set(contentRoot, discovery);
  }
  return discovery;
}

/** Every Skill, sorted by name. */
export async function findSkills(ctx: SkillsContext): Promise<Skill[]> {
  return (await discoverSkills(ctx)).skills;
}

/** Recent commits to a Skill's folder, newest first; none for a private repo. */
export async function skillCommits(github: GitHubSource, skill: Skill): Promise<SkillCommit[]> {
  if (skill.home.kind === 'repo' && skill.home.visibility === 'private') return [];
  const commits = await github.listCommits(skill.home.repo, skill.folder, { limit: SKILL_HISTORY_COMMITS });
  return commits.map((c) => ({ sha: c.sha, message: commitTitle(c.message), date: c.date, url: c.url }));
}

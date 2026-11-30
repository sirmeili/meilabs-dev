// Skills as plain data, and the pure parsing and views around them. No I/O:
// ./discover.ts reads GitHub and hands the files in here.
//
// A Skill has a home: Installable (a plugin in the meiskills marketplace) or
// a Repo skill (a folder in some repo, opted in by that repo's meilabs.yaml,
// ticket #35). Everything else about a Skill is the same for both.
import { parse as parseYaml } from 'yaml';
import { aboutLink, type AboutLink, type AboutType, type RefTitles } from '../entries/model.ts';

/** The meiskills marketplace: the home of every Installable Skill. */
export const MEISKILLS_REPO = 'sirmeili/meiskills';

export type SkillHome =
  | {
      kind: 'installable';
      /** The marketplace repo, "owner/name". */
      repo: string;
      /** The marketplace's `name` from marketplace.json, as in `/plugin install <plugin>@<marketplace>`. */
      marketplace: string;
      plugin: string;
      /** The plugin's version from plugin.json, if it has one. */
      version?: string;
    }
  | {
      kind: 'repo';
      repo: string;
      visibility: 'public' | 'private';
    };

/** What a Skill can have come from. */
export const CAME_FROM_TYPES = ['project', 'track', 'area'] as const satisfies readonly AboutType[];
export type CameFromType = (typeof CAME_FROM_TYPES)[number];

export interface CameFromRef {
  type: CameFromType;
  id: string;
}

export interface AdaptedFrom {
  name: string;
  url?: string;
}

export interface SkillCommit {
  sha: string;
  message: string;
  date: string;
  url: string;
}

export interface Skill {
  /** The skill's folder name: the page is /skills/<id>/ and Entries cite it as `skill: <id>`. */
  id: string;
  /** From SKILL.md frontmatter (the folder name if it has none). */
  name: string;
  description: string;
  home: SkillHome;
  /** The skill's folder in its repo, e.g. "plugins/<plugin>/skills/<id>". */
  folder: string;
  cameFrom: CameFromRef[];
  adaptedFrom?: AdaptedFrom;
  /** SKILL.md without its frontmatter. */
  body: string;
}

export interface SkillFile {
  name?: string;
  description?: string;
  body: string;
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** A SKILL.md: its frontmatter `name` and `description`, and the Markdown after it. */
export function parseSkillFile(text: string): SkillFile {
  const m = FRONTMATTER.exec(text);
  if (!m) return { body: text };
  const data = parseYaml(m[1]) as unknown;
  const fields = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : undefined);
  return { name: str(fields.name) || undefined, description: str(fields.description) || undefined, body: text.slice(m[0].length) };
}

/** What a repo's meilabs.yaml says about one skill folder, under `skills: {<folder>: …}`. */
export interface SkillMeta {
  /** `came-from:` refs; anything that isn't a `{project|track|area: id}` ref is dropped. */
  cameFrom: CameFromRef[];
  adaptedFrom?: AdaptedFrom;
  /** `not-mine: true`: a folder copied from someone else, never shown (Repo skills, #35). */
  notMine: boolean;
}

export function parseCameFromRef(raw: unknown): CameFromRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const pairs = Object.entries(raw);
  if (pairs.length !== 1) return null;
  const [type, id] = pairs[0];
  if (!(CAME_FROM_TYPES as readonly string[]).includes(type) || typeof id !== 'string' || !id) return null;
  return { type: type as CameFromType, id };
}

function parseAdaptedFrom(raw: unknown): AdaptedFrom | undefined {
  if (typeof raw === 'string' && raw.trim()) return { name: raw.trim() };
  if (raw && typeof raw === 'object') {
    const { name, url } = raw as Record<string, unknown>;
    if (typeof name === 'string' && name.trim()) {
      return { name: name.trim(), ...(typeof url === 'string' && url ? { url } : {}) };
    }
  }
  return undefined;
}

/**
 * The `skills:` map of a meilabs.yaml (null when the repo has none), by
 * folder name:
 *
 *   skills:
 *     red-check:
 *       came-from: [{track: agentic-engineering}, {project: widget}]
 *       adapted-from: {name: "Matt Pocock's tdd skill", url: https://…}   # or a plain string
 *     borrowed-thing:
 *       not-mine: true
 */
export function parseSkillsMeta(yamlText: string | null): Map<string, SkillMeta> {
  const out = new Map<string, SkillMeta>();
  if (!yamlText) return out;
  const doc = parseYaml(yamlText) as unknown;
  const skills = doc && typeof doc === 'object' ? (doc as Record<string, unknown>).skills : undefined;
  if (!skills || typeof skills !== 'object' || Array.isArray(skills)) return out;
  for (const [folder, raw] of Object.entries(skills)) {
    const fields = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const list: unknown[] = Array.isArray(fields['came-from']) ? fields['came-from'] : [];
    out.set(folder, {
      cameFrom: list.map(parseCameFromRef).filter((r): r is CameFromRef => r !== null),
      adaptedFrom: parseAdaptedFrom(fields['adapted-from']),
      notMine: fields['not-mine'] === true,
    });
  }
  return out;
}

export interface InstallCommand {
  label: string;
  command: string;
}

/** The command that adds the meiskills marketplace to Claude Code. */
export function marketplaceAddCommand(repo = MEISKILLS_REPO): string {
  return `/plugin marketplace add ${repo}`;
}

/** How to install and run an Installable Skill; none for a Repo skill. */
export function installCommands(skill: Pick<Skill, 'id' | 'home'>): InstallCommand[] {
  const { home } = skill;
  if (home.kind !== 'installable') return [];
  return [
    { label: 'Add the marketplace', command: marketplaceAddCommand(home.repo) },
    { label: 'Install the plugin', command: `/plugin install ${home.plugin}@${home.marketplace}` },
    { label: 'Run the Skill', command: `/${home.plugin}:${skill.id}` },
  ];
}

/** The badge on a Skill's home. */
export function homeBadge(home: SkillHome): string {
  return home.kind === 'installable' ? 'Installable' : 'Repo skill';
}

/** Where a Skill's folder is on GitHub; none for a private repo. */
export function folderUrl(skill: Pick<Skill, 'home' | 'folder'>): string | undefined {
  if (skill.home.kind === 'repo' && skill.home.visibility === 'private') return undefined;
  return `https://github.com/${skill.home.repo}/tree/HEAD/${skill.folder}`;
}

/** "Came from" refs as links (same addresses and labels as an Entry's `about:`). */
export function cameFromLinks(refs: readonly CameFromRef[], titles?: RefTitles): AboutLink[] {
  return refs.map((ref) => aboutLink(ref, titles));
}

/** A commit's first line. */
export function commitTitle(message: string): string {
  return message.split('\n')[0].trim();
}

/** Skills in the order lists show them: by name. */
export function sortSkills<T extends { name: string; id: string }>(skills: readonly T[]): T[] {
  return [...skills].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

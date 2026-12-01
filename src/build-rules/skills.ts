// Build rules for Skills (found through the GitHub source, src/skills/).
//
// CI logs are public, so a message never names a private repo's skill folder
// or quotes what it found there: it says "a private repo skill folder in
// <repo>" (the repo's name is already public, in its stub).
import { discoverSkills } from '../skills/discover.ts';
import { refLink } from '../entries/model.ts';
import { skillHref, type Skill } from '../skills/model.ts';
import { linkIntoRepo } from '../projects/model.ts';
import type { BuildRule, Finding } from './index.ts';

/** How a skill folder reads in a message: "owner/name/<folder>", or redacted for a private repo. */
function describeFolder(repo: string, folder: string, isPrivate: boolean): string {
  return isPrivate ? `a private repo skill folder in ${repo}` : `${repo}/${folder}`;
}

const isPrivateSkill = (skill: Skill) => skill.home.kind === 'repo' && skill.home.visibility === 'private';

/** How a Skill reads in a message: `Skill "<id>" (owner/name/<folder>)`, or redacted for a private repo. */
function describeSkill(skill: Skill): string {
  return isPrivateSkill(skill)
    ? describeFolder(skill.home.repo, skill.folder, true)
    : `Skill "${skill.id}" (${describeFolder(skill.home.repo, skill.folder, false)})`;
}

/** What a private Repo skill shows that could link into its repo: [field, text]. */
function shownFields(skill: Skill): [string, string | undefined][] {
  return [
    ['name', skill.name],
    ['description', skill.description],
    ['adapted-from', skill.adaptedFrom?.url],
    ['SKILL.md', skill.body],
    ...skill.cameFrom.map((ref) => refLink(ref)).flatMap((l): [string, string][] => [['came-from', l.href], ['came-from', l.label]]),
  ];
}

export const skillRules: BuildRule = async (ctx) => {
  const warnings: Finding[] = [];
  const { skills, unlisted, errors: unread } = await discoverSkills(ctx);
  const errors: Finding[] = [...unread];
  // A Skill's id is its folder name, so two Skills with one folder name would share a page.
  const sharing = new Map<string, Skill[]>();
  for (const skill of skills) sharing.set(skill.id, [...(sharing.get(skill.id) ?? []), skill]);
  for (const [id, same] of sharing) {
    if (same.length < 2) continue;
    const where = same.map((s) => describeFolder(s.home.repo, s.folder, isPrivateSkill(s)));
    const name = same.every(isPrivateSkill) ? 'a folder name' : `the folder name "${id}", so they'd share ${skillHref(id)}`;
    errors.push({
      rule: 'duplicate-skill',
      message: `Skills in ${where.join(' and ')} share ${name}; rename one, or mark a Repo skill "not-mine: true"`,
    });
  }
  for (const { repo, folder, private: isPrivate } of unlisted) {
    warnings.push({
      rule: 'unlisted-repo-skill',
      message: `${describeFolder(repo, folder, isPrivate)} isn't listed under skills: in ${repo}'s meilabs.yaml, so it isn't shown; list it, or mark it "not-mine: true"`,
    });
  }
  for (const skill of skills) {
    // The leak guard: a private Repo skill's page must never link into its repo.
    if (isPrivateSkill(skill)) {
      for (const [field, value] of shownFields(skill)) {
        if (value && linkIntoRepo(value, skill.home.repo)) {
          errors.push({
            rule: 'private-repo-leak',
            message: `${describeSkill(skill)}: its ${field} links into the private repo ${skill.home.repo}`,
          });
        }
      }
    }
    if (skill.cameFrom.length === 0) {
      warnings.push({
        rule: 'skill-without-came-from',
        message: `${describeSkill(skill)} has no "Came from" link; add one under skills: in ${skill.home.repo}'s meilabs.yaml`,
      });
    }
  }
  return { errors, warnings };
};

// Build rules for Skills (found through the GitHub source, src/skills/).
import { discoverSkills } from '../skills/discover.ts';
import { linkIntoRepo } from '../projects/load.ts';
import type { BuildRule, Finding } from './index.ts';

export const skillRules: BuildRule = async (ctx) => {
  const warnings: Finding[] = [];
  const { skills, unlisted, errors: unread } = await discoverSkills(ctx);
  const errors: Finding[] = [...unread];
  // A Skill's id is its folder name, so two Skills with one folder name would share a page.
  const homes = new Map<string, string[]>();
  for (const skill of skills) homes.set(skill.id, [...(homes.get(skill.id) ?? []), `${skill.home.repo}/${skill.folder}`]);
  for (const [id, where] of homes) {
    if (where.length > 1) {
      errors.push({
        rule: 'duplicate-skill',
        message: `Skills in ${where.join(' and ')} share the folder name "${id}", so they'd share /skills/${id}/; rename one, or mark a Repo skill "not-mine: true"`,
      });
    }
  }
  for (const { repo, folder } of unlisted) {
    warnings.push({
      rule: 'unlisted-repo-skill',
      message: `${repo}/${folder} isn't listed under skills: in ${repo}'s meilabs.yaml, so it isn't shown; list it, or mark it "not-mine: true"`,
    });
  }
  for (const skill of skills) {
    // The leak guard: a private Repo skill's page must never link into its repo.
    if (skill.home.kind === 'repo' && skill.home.visibility === 'private') {
      const shown: [string, string | undefined][] = [
        ['name', skill.name],
        ['description', skill.description],
        ['adapted-from', skill.adaptedFrom?.url],
        ['SKILL.md', skill.body],
      ];
      for (const [field, value] of shown) {
        const link = value && linkIntoRepo(value, skill.home.repo);
        if (link) {
          errors.push({
            rule: 'private-repo-leak',
            message: `Skill "${skill.id}": its ${field} links into the private repo ${skill.home.repo} (${link})`,
          });
        }
      }
    }
    if (skill.cameFrom.length === 0) {
      warnings.push({
        rule: 'skill-without-came-from',
        message: `Skill "${skill.id}" (${skill.home.repo}/${skill.folder}) has no "Came from" link; add one under skills: in ${skill.home.repo}'s meilabs.yaml`,
      });
    }
  }
  return { errors, warnings };
};

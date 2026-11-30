// Build rules for Skills (found through the GitHub source, src/skills/).
import { findSkills } from '../skills/discover.ts';
import type { BuildRule, Finding } from './index.ts';

export const skillRules: BuildRule = async ({ github }) => {
  const warnings: Finding[] = [];
  for (const skill of await findSkills(github)) {
    if (skill.cameFrom.length === 0) {
      warnings.push({
        rule: 'skill-without-came-from',
        message: `Skill "${skill.id}" (${skill.home.repo}/${skill.folder}) has no "Came from" link; add one under skills: in ${skill.home.repo}'s meilabs.yaml`,
      });
    }
  }
  return { warnings };
};

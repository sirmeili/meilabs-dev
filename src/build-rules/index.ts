// Build rules: checks that run over the content before the site is built.
// Errors fail the build (so a bad deploy never replaces a good one); warnings
// are printed and the build carries on.
//
// To add a rule, write a BuildRule and add it to `rules` below. Give each
// finding a stable kebab-case `rule` id: fixture tests match on it.
import { stat } from 'node:fs/promises';
import type { GitHubSource } from '../github/index.ts';
import { entryRules } from './entries.ts';
import { learningRules } from './learning.ts';
import { skillRules } from './skills.ts';
import { projectRules } from './projects.ts';
import { suggestionRules } from './suggestions.ts';

export interface Finding {
  /** Stable id of the rule, e.g. "content-root-missing". */
  rule: string;
  message: string;
}

export interface BuildRuleResults {
  errors: Finding[];
  warnings: Finding[];
}

export interface BuildRuleContext {
  contentRoot: string;
  github: GitHubSource;
}

export type BuildRule = (ctx: BuildRuleContext) => Promise<Partial<BuildRuleResults>> | Partial<BuildRuleResults>;

const contentRootExists: BuildRule = async ({ contentRoot }) => {
  const isDir = await stat(contentRoot).then((s) => s.isDirectory(), () => false);
  return isDir ? {} : { errors: [{ rule: 'content-root-missing', message: `no content folder at ${contentRoot}` }] };
};

export const rules: BuildRule[] = [contentRootExists, entryRules, skillRules, projectRules, learningRules, suggestionRules];

export async function runBuildRules(ctx: BuildRuleContext, ruleList: BuildRule[] = rules): Promise<BuildRuleResults> {
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  for (const rule of ruleList) {
    const found = await rule(ctx);
    errors.push(...(found.errors ?? []));
    warnings.push(...(found.warnings ?? []));
  }
  return { errors, warnings };
}

/** One line per finding, in the form tests and the Owner read: "[meilabs] error <rule>: <message>". */
export function formatFinding(level: 'error' | 'warning', finding: Finding): string {
  return `[meilabs] ${level} ${finding.rule}: ${finding.message}`;
}

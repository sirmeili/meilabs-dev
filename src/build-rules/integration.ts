// Runs the build rules at the start of `astro build`: prints every finding,
// and stops the build if any is an error.
import type { AstroIntegration } from 'astro';
import type { BuildConfig } from '../config.ts';
import { createGitHubSource } from '../github/index.ts';
import { formatFinding, runBuildRules } from './index.ts';

export function buildRules(config: BuildConfig): AstroIntegration {
  return {
    name: 'meilabs-build-rules',
    hooks: {
      'astro:build:start': async () => {
        const { errors, warnings } = await runBuildRules({
          contentRoot: config.contentRoot,
          github: createGitHubSource(config.github),
        });
        for (const w of warnings) console.warn(formatFinding('warning', w));
        for (const e of errors) console.error(formatFinding('error', e));
        if (errors.length) {
          throw new Error(`Build rules found ${errors.length} error(s); see the [meilabs] error lines above.`);
        }
      },
    },
  };
}

import { defineConfig } from 'astro/config';
import { pinBuildConfig, readBuildConfig } from './src/config.ts';
import { buildRules } from './src/build-rules/integration.ts';

// Pages read the settings again from their bundled code, where a relative
// folder or a default would resolve inside the build output.
pinBuildConfig();
const config = readBuildConfig();

export default defineConfig({
  site: 'https://meilabs.dev',
  outDir: config.outDir,
  ...(config.cacheDir ? { cacheDir: config.cacheDir } : {}),
  build: { format: 'directory' },
  integrations: [buildRules(config)],
});

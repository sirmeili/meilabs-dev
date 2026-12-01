import { defineConfig } from 'astro/config';
import { readBuildConfig } from './src/config.ts';
import { buildRules } from './src/build-rules/integration.ts';

const config = readBuildConfig();

export default defineConfig({
  site: 'https://meilabs.dev',
  outDir: config.outDir,
  build: { format: 'directory' },
  integrations: [buildRules(config)],
});

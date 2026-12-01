import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/browser/**', 'node_modules/**'],
    // Fixture builds run `astro build` in this repo; one at a time keeps them
    // from racing on Astro's generated files. Each run builds into its own
    // folder (tests/support/fixture-builds-dir.ts), so two runs don't race either.
    fileParallelism: false,
    globalSetup: ['tests/support/fixture-builds-dir.ts'],
    testTimeout: 180_000,
    hookTimeout: 180_000,
  },
});

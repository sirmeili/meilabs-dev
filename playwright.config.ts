// Test seam 2: the browser, against the built fixture site. Only for
// client-side behaviour; everything else is checked by the fixture build.
//
// Model views (#120) have a fixture site of their own, served on a second
// port, so the site fixture's pages and counts stay as they are: their specs
// are tests/browser/model-views*.spec.ts, run by the model-views project.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4329;
const MODEL_VIEWS_PORT = 4330;
const MODEL_VIEWS_SPECS = /model-views.*\.spec\.ts$/;

export default defineConfig({
  testDir: 'tests/browser',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: MODEL_VIEWS_SPECS },
    {
      name: 'model-views',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${MODEL_VIEWS_PORT}` },
      testMatch: MODEL_VIEWS_SPECS,
    },
  ],
  webServer: [
    {
      command: `node scripts/serve-fixture.ts site ${PORT}`,
      url: `http://127.0.0.1:${PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `node scripts/serve-fixture.ts model-views ${MODEL_VIEWS_PORT}`,
      url: `http://127.0.0.1:${MODEL_VIEWS_PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});

// Browser-test helpers for Model views (#120), against the model-views
// fixture site (playwright.config.ts serves it on its own port).
//
// A public Model view's manifest is on raw.githubusercontent.com. Tests never
// reach GitHub: serveModels() answers those requests from the fixture repos'
// main branches (tests/fixtures/model-views/github/repos/<owner>/<name>/branches/main/),
// as the fixture GitHub source does for the build.
//
// The vendored viewer page loads three.js r128, fflate and Google Fonts from
// their CDNs, as released (public/vendor/3d-mockup-viewer/0.3.0/README.md). The
// tests let three.js and fflate load from there (no copy of them is kept in
// this repo) and drop the fonts, which the model doesn't need.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { repoRoot } from '../../scripts/build-fixture.ts';

const REPOS = path.join(repoRoot, 'tests', 'fixtures', 'model-views', 'github', 'repos');
const RAW = /^https:\/\/raw\.githubusercontent\.com\/([\w.-]+)\/([\w.-]+)\/main\/(.+)$/;

const TYPES: Record<string, string> = { '.json': 'application/json', '.stl': 'model/stl', '.scad': 'text/plain' };

export interface ServedModels {
  /** Every raw.githubusercontent.com URL the page (or a viewer in it) asked for, in order. */
  requested: string[];
}

/**
 * Serves raw.githubusercontent.com from the fixture repos, with CORS as GitHub
 * sends it. `answer` may answer a URL itself first (say, with a 404); return
 * false to let the fixture file be served.
 */
export async function serveModels(page: Page, answer?: (url: string) => { status: number } | false): Promise<ServedModels> {
  const served: ServedModels = { requested: [] };
  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
  await page.route(RAW, async (route) => {
    const url = route.request().url();
    served.requested.push(url);
    const headers = { 'access-control-allow-origin': '*' };
    const own = answer?.(url);
    if (own) return route.fulfill({ status: own.status, headers, body: '' });
    const [, owner, name, file] = url.match(RAW)!;
    const body = await readFile(path.join(REPOS, owner, name, 'branches', 'main', ...decodeURI(file).split('/'))).catch(() => null);
    if (!body) return route.fulfill({ status: 404, headers, body: '404: Not Found' });
    return route.fulfill({ status: 200, headers: { ...headers, 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }, body });
  });
  return served;
}

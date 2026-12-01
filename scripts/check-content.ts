// The content check: loads every content collection and runs the build rules,
// the same code `astro build` runs, but renders no pages.
//
//   npm run check:content
//
// It reads the same settings as the build (src/config.ts). With the live
// GitHub source and no GITHUB_TOKEN set, it uses your `gh` login's token, as
// the local real build does with GITHUB_TOKEN=$(gh auth token).
//
// Prints each finding as "[meilabs] <level> <rule>: <message>" and exits
// non-zero if there's any error. Warnings are printed and don't fail it.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { sync } from 'astro';
import { readBuildConfig, repoRoot } from '../src/config.ts';
import { createGitHubSource } from '../src/github/index.ts';
import { formatFinding, runBuildRules } from '../src/build-rules/index.ts';

function ghToken(): string | undefined {
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined;
  } catch {
    return undefined;
  }
}

/** Astro's error message, plus the file it's about (relative to the content root) when Astro knows it. */
function describeSyncError(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const file = (e as { loc?: { file?: string } }).loc?.file;
  return file ? `${path.relative(config.contentRoot, file)}: ${e.message}` : e.message;
}

// Set in process.env, not a copy: the content collections read their settings from it too.
if ((process.env.MEILABS_GITHUB_SOURCE ?? 'live') === 'live' && !process.env.GITHUB_TOKEN) {
  const token = ghToken();
  if (token) process.env.GITHUB_TOKEN = token;
}
const config = readBuildConfig();

let failed = false;

const { errors, warnings } = await runBuildRules({
  contentRoot: config.contentRoot,
  github: createGitHubSource(config.github),
});
for (const w of warnings) console.warn(formatFinding('warning', w));
for (const e of errors) console.error(formatFinding('error', e));
if (errors.length) failed = true;

// Loads every content collection, checking each file against its schema.
try {
  await sync({ root: repoRoot, logLevel: 'warn' });
} catch (e) {
  console.error(formatFinding('error', { rule: 'content-collection', message: describeSyncError(e) }));
  failed = true;
}

if (failed) {
  console.error('Content check failed; see the [meilabs] error lines above.');
  process.exit(1);
}
console.log(`Content check passed${warnings.length ? ` with ${warnings.length} warning(s)` : ''}.`);

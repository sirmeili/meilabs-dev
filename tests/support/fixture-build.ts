// Test seam 1: build the site from a fixture case and look at what a Visitor
// or the Owner sees, either the build result (passed, or failed with which
// error; which warnings) or the built HTML.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseHTML } from 'linkedom';
import { inject } from 'vitest';
import { fixtureOutDir, runFixtureBuild } from '../../scripts/build-fixture.ts';

export interface BuildMessage {
  rule: string;
  message: string;
}

export interface FixtureBuild {
  passed: boolean;
  errors: BuildMessage[];
  warnings: BuildMessage[];
  /** Everything the build printed. */
  output: string;
  /** The folder the built site is in (this test run's own). */
  outDir: string;
  /** The built page at a site path such as "/" or "/404.html", parsed. */
  page(sitePath: string): Promise<Document>;
}

// Build rules print one line per finding: "[meilabs] error <rule>: <message>".
const FINDING = /\[meilabs\] (error|warning) ([\w-]+): (.*)$/gm;

const builds = new Map<string, Promise<FixtureBuild>>();

/** Builds a fixture case once per test run and returns the result. */
export function buildFixture(caseName: string): Promise<FixtureBuild> {
  let build = builds.get(caseName);
  if (!build) {
    build = doBuild(caseName);
    builds.set(caseName, build);
  }
  return build;
}

async function doBuild(caseName: string): Promise<FixtureBuild> {
  const buildsDir = inject('fixtureBuildsDir');
  const { exitCode, output } = await runFixtureBuild(caseName, { buildsDir });
  const errors: BuildMessage[] = [];
  const warnings: BuildMessage[] = [];
  for (const [, level, rule, message] of output.matchAll(FINDING)) {
    (level === 'error' ? errors : warnings).push({ rule, message: message.trim() });
  }
  const outDir = fixtureOutDir(caseName, buildsDir);
  return {
    passed: exitCode === 0,
    errors,
    warnings,
    output,
    outDir,
    async page(sitePath) {
      if (exitCode !== 0) throw new Error(`fixture "${caseName}" did not build:\n${output}`);
      const file = sitePath.endsWith('.html') ? sitePath : path.join(sitePath, 'index.html');
      const html = await readFile(path.join(outDir, file), 'utf8');
      return parseHTML(html).document as unknown as Document;
    },
  };
}

function matches(finding: BuildMessage, rule: string, message?: string | RegExp): boolean {
  if (finding.rule !== rule) return false;
  if (message === undefined) return true;
  return typeof message === 'string' ? finding.message.includes(message) : message.test(finding.message);
}

/** Fails unless building the case fails with the given build rule error. */
export async function expectBuildError(caseName: string, rule: string, message?: string | RegExp): Promise<BuildMessage> {
  const build = await buildFixture(caseName);
  if (build.passed) {
    throw new Error(`expected fixture "${caseName}" to fail with error "${rule}", but the build passed`);
  }
  const found = build.errors.find((e) => matches(e, rule, message));
  if (!found) {
    throw new Error(`expected fixture "${caseName}" to fail with error "${rule}", but got:\n${build.output}`);
  }
  return found;
}

/** Fails unless building the case passes and prints the given build rule warning. */
export async function expectBuildWarning(caseName: string, rule: string, message?: string | RegExp): Promise<BuildMessage> {
  const build = await buildFixture(caseName);
  if (!build.passed) {
    throw new Error(`expected fixture "${caseName}" to build with warning "${rule}", but the build failed:\n${build.output}`);
  }
  const found = build.warnings.find((w) => matches(w, rule, message));
  if (!found) {
    throw new Error(`expected fixture "${caseName}" to warn "${rule}", but got:\n${build.output}`);
  }
  return found;
}

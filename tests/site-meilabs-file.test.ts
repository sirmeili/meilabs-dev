// This repo's own meilabs file (spec story 69): it holds only `skills:`, so
// its Repo skills appear without meilabs becoming a Project. The build reads
// it through the GitHub source like any repo's (see tests/fixture-build/repo-skills.test.ts).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { repoRoot } from '../src/config.ts';
import { parseSkillsMeta } from '../src/skills/model.ts';

describe("this repo's meilabs.yaml", () => {
  it('exists and holds only a `skills:` map', async () => {
    const source = await readFile(path.join(repoRoot, 'meilabs.yaml'), 'utf8');
    const doc = parseYaml(source) as Record<string, unknown>;

    expect(Object.keys(doc)).toEqual(['skills']);
    expect(doc.skills === null || (typeof doc.skills === 'object' && !Array.isArray(doc.skills))).toBe(true);
    expect(() => parseSkillsMeta(source)).not.toThrow();
  });
});

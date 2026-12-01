// The content check (`npm run check:content`, spec #38): loads every content
// collection and runs the build rules, the same code the build runs, without
// rendering pages. Run here against fixture cases with the fixture GitHub source.
import { describe, expect, it } from 'vitest';
import { runContentCheck } from '../support/content-check.ts';

describe('the content check', () => {
  it('passes valid content, printing its warnings', async () => {
    const check = await runContentCheck('a-skill-without-came-from');

    expect(check.exitCode).toBe(0);
    expect(check.output).toMatch(/\[meilabs\] warning skill-without-came-from: /);
  });

  it('builds no pages', async () => {
    const check = await runContentCheck('a-skill-without-came-from');

    expect(check.pagesWritten).toEqual([]);
  });
});

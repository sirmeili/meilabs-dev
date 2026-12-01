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

  it('fails on an Entry whose filename date and `date` differ, naming the error', async () => {
    const check = await runContentCheck('an-entry-dated-unlike-its-filename');

    expect(check.exitCode).not.toBe(0);
    expect(check.output).toMatch(/\[meilabs\] error entry-date-mismatch: entries\/2026-11-05-late-night\.md .*2026-11-06/);
  });

  it('fails on a broken ref, naming the error', async () => {
    const check = await runContentCheck('an-entry-about-a-missing-project');

    expect(check.exitCode).not.toBe(0);
    expect(check.output).toMatch(/\[meilabs\] error broken-ref: entries\/2026-11-07-widget-notes\.md .*project: widget/);
  });

  it('fails on content its collection’s schema rejects, naming the file', async () => {
    const check = await runContentCheck('an-entry-of-an-unknown-kind');

    expect(check.exitCode).not.toBe(0);
    expect(check.output).toMatch(/\[meilabs\] error content-collection: entries\/2026-11-08-a-rant\.md: /);
    expect(check.output).toMatch(/\*\*kind\*\*: Invalid option/);
  });

  it('builds no pages', async () => {
    const check = await runContentCheck('a-skill-without-came-from');

    expect(check.output).toMatch(/Content check passed/);
    expect(check.pagesWritten).toEqual([]);
  });
});

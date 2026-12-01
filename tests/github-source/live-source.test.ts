// The live GitHub source, against answers recorded from GitHub
// (tests/github-source/recorded/, replayed by tests/support/recorded-github.ts).
// Only the reads added for the Project page (#62) are covered so far.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGitHubSource, RepoUnreadableError } from '../../src/github/index.ts';
import { answer, recorded, replayGitHub } from '../support/recorded-github.ts';

const github = createGitHubSource({ kind: 'live', token: 'test-token' });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('live GitHub source: releases', () => {
  it('lists a repo’s published releases newest first, across pages, leaving out drafts', async () => {
    replayGitHub({
      '/repos/cli/cli/releases?per_page=100': recorded('cli-releases-page-1'),
      '/repositories/212613049/releases?per_page=100&page=2': recorded('cli-releases-page-2'),
    });

    expect(await github.listReleases('cli/cli')).toEqual([
      { tag: 'v2.106.0', date: '2026-11-25T22:48:46Z', url: 'https://github.com/cli/cli/releases/tag/v2.106.0' },
      { tag: 'v2.105.0', date: '2026-11-18T00:18:35Z', url: 'https://github.com/cli/cli/releases/tag/v2.105.0' },
      { tag: 'v2.104.0', date: '2026-11-12T19:03:51Z', url: 'https://github.com/cli/cli/releases/tag/v2.104.0' },
      { tag: 'v2.103.3', date: '2026-10-26T19:20:08Z', url: 'https://github.com/cli/cli/releases/tag/v2.103.3' },
      { tag: 'v2.103.2', date: '2026-10-23T20:24:12Z', url: 'https://github.com/cli/cli/releases/tag/v2.103.2' },
      { tag: 'v2.103.1', date: '2026-10-23T16:24:01Z', url: 'https://github.com/cli/cli/releases/tag/v2.103.1' },
    ]);
  });

  it('lists none for a repo with no releases', async () => {
    replayGitHub({ '/repos/octocat/Hello-World/releases?per_page=100': answer(200, []) });

    expect(await github.listReleases('octocat/Hello-World')).toEqual([]);
  });

  it('throws RepoUnreadableError for a repo it can’t read', async () => {
    replayGitHub({ '/repos/sirmeili/no-such-repo/releases?per_page=100': recorded('not-found') });

    await expect(github.listReleases('sirmeili/no-such-repo')).rejects.toBeInstanceOf(RepoUnreadableError);
  });
});

describe('live GitHub source: languages', () => {
  it('lists a repo’s languages, most code first', async () => {
    replayGitHub({ '/repos/cli/cli/languages': recorded('cli-languages') });

    expect(await github.listLanguages('cli/cli')).toEqual(['Go', 'TypeScript', 'Shell', 'Makefile', 'PowerShell', 'Batchfile']);
  });

  it('lists none for a repo GitHub found no code in', async () => {
    replayGitHub({ '/repos/octocat/Hello-World/languages': answer(200, {}) });

    expect(await github.listLanguages('octocat/Hello-World')).toEqual([]);
  });

  it('throws RepoUnreadableError for a repo it can’t read', async () => {
    replayGitHub({ '/repos/sirmeili/no-such-repo/languages': recorded('not-found') });

    await expect(github.listLanguages('sirmeili/no-such-repo')).rejects.toBeInstanceOf(RepoUnreadableError);
  });
});

describe('live GitHub source: first commit', () => {
  it('dates a repo’s first commit from the last page of its history, without reading the pages between', async () => {
    const calls = replayGitHub({
      '/repos/octocat/Hello-World/commits?per_page=1': recorded('hello-world-commits-page-1'),
      '/repositories/1296269/commits?per_page=1&page=3': recorded('hello-world-commits-last-page'),
    });

    expect(await github.firstCommitDate('octocat/Hello-World')).toBe('2011-01-26T19:06:08Z');
    expect(calls).toHaveLength(2);
  });

  it('dates a one-page history from its only page', async () => {
    replayGitHub({
      '/repos/sirmeili/tiny/commits?per_page=1': answer(200, [
        { sha: 'abc', html_url: 'https://github.com/sirmeili/tiny/commit/abc', commit: { message: 'start', author: { date: '2026-09-01T10:00:00Z' } } },
      ]),
    });

    expect(await github.firstCommitDate('sirmeili/tiny')).toBe('2026-09-01T10:00:00Z');
  });

  it('is null for a repo with no commits yet', async () => {
    replayGitHub({ '/repos/sirmeili/empty/commits?per_page=1': answer(409, { message: 'Git Repository is empty.', status: '409' }) });

    expect(await github.firstCommitDate('sirmeili/empty')).toBeNull();
  });

  it('throws RepoUnreadableError for a repo it can’t read', async () => {
    replayGitHub({ '/repos/sirmeili/no-such-repo/commits?per_page=1': recorded('not-found') });

    await expect(github.firstCommitDate('sirmeili/no-such-repo')).rejects.toBeInstanceOf(RepoUnreadableError);
  });
});

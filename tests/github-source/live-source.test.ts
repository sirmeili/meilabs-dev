// The live GitHub source, against answers recorded from GitHub
// (tests/github-source/recorded/, replayed by tests/support/recorded-github.ts).
// Only the reads added for the Project page (#62) are covered so far.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGitHubSource, RepoUnreadableError } from '../../src/github/index.ts';
import { answer, rawAnswer, recorded, replayGitHub } from '../support/recorded-github.ts';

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

describe('live GitHub source: files in a folder', () => {
  it('lists the names of the files in a folder, sorted', async () => {
    replayGitHub({ '/repos/npryce/adr-tools/contents/doc/adr': recorded('adr-tools-contents-doc-adr') });

    expect(await github.listFiles('npryce/adr-tools', 'doc/adr')).toEqual([
      '0001-record-architecture-decisions.md',
      '0002-implement-as-shell-scripts.md',
      '0003-single-command-with-subcommands.md',
      '0004-markdown-format.md',
      '0005-help-comments.md',
      '0006-packaging-and-distribution-in-other-version-control-repositories.md',
      '0007-invoke-adr-config-executable-to-get-configuration.md',
      '0008-use-iso-8601-format-for-dates.md',
      '0009-help-scripts.md',
    ]);
  });

  it('leaves out the folders inside it', async () => {
    replayGitHub({
      '/repos/sirmeili/mixed/contents/docs': answer(200, [
        { name: 'adr', path: 'docs/adr', type: 'dir' },
        { name: 'README.md', path: 'docs/README.md', type: 'file' },
      ]),
    });

    expect(await github.listFiles('sirmeili/mixed', 'docs')).toEqual(['README.md']);
  });

  it('lists none when the repo has no such folder', async () => {
    replayGitHub({
      '/repos/npryce/adr-tools/contents/docs/adr': recorded('not-found'),
      '/repos/npryce/adr-tools': answer(200, { full_name: 'npryce/adr-tools', private: false }),
    });

    expect(await github.listFiles('npryce/adr-tools', 'docs/adr')).toEqual([]);
  });

  it('throws RepoUnreadableError for a repo it can’t read', async () => {
    replayGitHub({
      '/repos/sirmeili/no-such-repo/contents/docs/adr': recorded('not-found'),
      '/repos/sirmeili/no-such-repo': recorded('not-found'),
    });

    await expect(github.listFiles('sirmeili/no-such-repo', 'docs/adr')).rejects.toBeInstanceOf(RepoUnreadableError);
  });
});

describe('live GitHub source: a file’s bytes', () => {
  const part = new Uint8Array([0x00, 0xff, 0x80, 0x73, 0x6f, 0x6c, 0x69, 0x64]);

  it('reads a file’s bytes, as they are, on a branch', async () => {
    const calls = replayGitHub({ '/repos/sirmeili/turntable/contents/hardware/case/base.stl?ref=main': rawAnswer(part) });

    const bytes = await github.readFileBytes('sirmeili/turntable', 'hardware/case/base.stl', { ref: 'main' });

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect([...bytes!]).toEqual([...part]);
    expect(calls[0].accept).toBe('application/vnd.github.raw+json');
  });

  it('reads none when the repo has no such file', async () => {
    replayGitHub({
      '/repos/sirmeili/turntable/contents/hardware/none.stl': recorded('not-found'),
      '/repos/sirmeili/turntable': answer(200, { full_name: 'sirmeili/turntable', private: true }),
    });

    expect(await github.readFileBytes('sirmeili/turntable', 'hardware/none.stl')).toBeNull();
  });

  it('throws RepoUnreadableError for a repo it can’t read', async () => {
    replayGitHub({
      '/repos/sirmeili/no-such-repo/contents/hardware/case/base.stl': recorded('not-found'),
      '/repos/sirmeili/no-such-repo': recorded('not-found'),
    });

    await expect(github.readFileBytes('sirmeili/no-such-repo', 'hardware/case/base.stl')).rejects.toBeInstanceOf(RepoUnreadableError);
  });
});

describe('live GitHub source: sub-issues', () => {
  it('lists an issue’s sub-issues in order, with title, state and how far along their own sub-issues are', async () => {
    replayGitHub({ '/repos/sirmeili/meilabs-dev/issues/62/sub_issues?per_page=100': recorded('meilabs-dev-62-sub-issues') });

    const subIssues = await github.listSubIssues('sirmeili/meilabs-dev', 62);

    expect(subIssues.map((i) => i.number)).toEqual([63, 64, 65, 66, 67, 68, 69]);
    expect(subIssues.at(-1)).toEqual({
      number: 69,
      title: 'Project page: Build log',
      state: 'open',
      url: 'https://github.com/sirmeili/meilabs-dev/issues/69',
      subIssues: { total: 0, completed: 0 },
      milestone: null,
    });
  });

  it('reads the milestone a sub-issue is in', async () => {
    replayGitHub({
      '/repos/sirmeili/rollcall/issues/1/sub_issues?per_page=100': answer(200, [
        {
          number: 9,
          title: 'M10 2.1: Request form',
          state: 'open',
          html_url: 'https://github.com/sirmeili/rollcall/issues/9',
          milestone: { number: 4, title: 'M10 Print requests, Phase 2', state: 'open' },
        },
        { number: 10, title: 'Club logo', state: 'open', html_url: 'https://github.com/sirmeili/rollcall/issues/10', milestone: null },
      ]),
    });

    expect((await github.listSubIssues('sirmeili/rollcall', 1)).map((i) => [i.number, i.milestone])).toEqual([
      [9, 4],
      [10, null],
    ]);
  });

  it('reads how many of a sub-issue’s own sub-issues are closed', async () => {
    replayGitHub({
      '/repos/sirmeili/rollcall/issues/1/sub_issues?per_page=100': answer(200, [
        {
          number: 8,
          title: 'Dark mode',
          state: 'open',
          html_url: 'https://github.com/sirmeili/rollcall/issues/8',
          sub_issues_summary: { total: 2, completed: 1, percent_completed: 50 },
        },
      ]),
    });

    expect(await github.listSubIssues('sirmeili/rollcall', 1)).toEqual([
      { number: 8, title: 'Dark mode', state: 'open', url: 'https://github.com/sirmeili/rollcall/issues/8', subIssues: { total: 2, completed: 1 }, milestone: null },
    ]);
  });

  it('throws RepoUnreadableError for a repo it can’t read', async () => {
    replayGitHub({
      '/repos/sirmeili/no-such-repo/issues/1/sub_issues?per_page=100': recorded('not-found'),
      '/repos/sirmeili/no-such-repo': recorded('not-found'),
    });

    await expect(github.listSubIssues('sirmeili/no-such-repo', 1)).rejects.toBeInstanceOf(RepoUnreadableError);
  });

  it('fails, naming the issue, when a readable repo has no such issue', async () => {
    replayGitHub({
      '/repos/sirmeili/rollcall/issues/99/sub_issues?per_page=100': recorded('not-found'),
      '/repos/sirmeili/rollcall': answer(200, { private: false }),
    });

    const read = github.listSubIssues('sirmeili/rollcall', 99);

    await expect(read).rejects.not.toBeInstanceOf(RepoUnreadableError);
    await expect(read).rejects.toThrow('sirmeili/rollcall#99');
  });
});

describe('live GitHub source: milestones', () => {
  /** A milestone as GitHub's REST API answers it, with the fields the source reads. */
  const apiMilestone = (number: number, title: string, state: 'open' | 'closed', open: number, closed: number) => ({
    number,
    title,
    state,
    open_issues: open,
    closed_issues: closed,
    html_url: `https://github.com/sirmeili/rollcall/milestone/${number}`,
  });

  it('lists a repo’s milestones, open and closed, across pages, lowest number first, with their issue counts', async () => {
    replayGitHub({
      '/repos/sirmeili/rollcall/milestones?state=all&per_page=100': answer(200, [apiMilestone(3, 'M10 Print requests, Phase 2', 'open', 2, 1)], {
        link: '<https://api.github.com/repositories/1/milestones?state=all&per_page=100&page=2>; rel="next"',
      }),
      '/repositories/1/milestones?state=all&per_page=100&page=2': answer(200, [apiMilestone(1, 'M1 Sign-in', 'closed', 0, 4)]),
    });

    expect(await github.listMilestones('sirmeili/rollcall')).toEqual([
      { number: 1, title: 'M1 Sign-in', state: 'closed', openIssues: 0, closedIssues: 4, url: 'https://github.com/sirmeili/rollcall/milestone/1' },
      { number: 3, title: 'M10 Print requests, Phase 2', state: 'open', openIssues: 2, closedIssues: 1, url: 'https://github.com/sirmeili/rollcall/milestone/3' },
    ]);
  });

  it('lists none for a repo with no milestones', async () => {
    replayGitHub({ '/repos/octocat/Hello-World/milestones?state=all&per_page=100': answer(200, []) });

    expect(await github.listMilestones('octocat/Hello-World')).toEqual([]);
  });

  it('throws RepoUnreadableError for a repo it can’t read', async () => {
    replayGitHub({ '/repos/sirmeili/no-such-repo/milestones?state=all&per_page=100': recorded('not-found') });

    await expect(github.listMilestones('sirmeili/no-such-repo')).rejects.toBeInstanceOf(RepoUnreadableError);
  });
});

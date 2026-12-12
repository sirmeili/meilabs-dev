// The fixture GitHub source serves the GitHubSource calls from files on disk,
// so fixture builds see what a live build would. Its layout is documented in
// src/github/fixture.ts.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createGitHubSource, RepoUnreadableError } from '../../src/github/index.ts';
import { repoRoot } from '../../src/config.ts';

const github = createGitHubSource({
  kind: 'fixture',
  dir: path.join(repoRoot, 'tests', 'fixtures', 'github-source', 'github'),
});

describe('fixture GitHub source', () => {
  it('reads a file at a path in a repo', async () => {
    expect(await github.readFile('sirmeili/widget', 'meilabs.yaml')).toBe('name: Widget\nstatus: active\n');
  });

  it('returns null for a file the repo doesn’t have', async () => {
    expect(await github.readFile('sirmeili/widget', 'no-such-file.yaml')).toBeNull();
  });

  it('gets a repo’s visibility', async () => {
    expect(await github.getVisibility('sirmeili/widget')).toBe('public');
    expect(await github.getVisibility('sirmeili/secret-lab')).toBe('private');
  });

  it('refuses every call on a repo it can’t read', async () => {
    await expect(github.getVisibility('sirmeili/unreadable')).rejects.toBeInstanceOf(RepoUnreadableError);
    await expect(github.readFile('sirmeili/unreadable', 'meilabs.yaml')).rejects.toBeInstanceOf(RepoUnreadableError);
    await expect(github.listCommits('sirmeili/unreadable', 'src')).rejects.toBeInstanceOf(RepoUnreadableError);
    await expect(github.listFolders('sirmeili/unreadable', 'skills')).rejects.toBeInstanceOf(RepoUnreadableError);
  });

  it('lists the folders in a folder by name, leaving out files', async () => {
    expect(await github.listFolders('sirmeili/widget', 'skills')).toEqual(['alpha', 'beta']);
  });

  it('lists no folders for a path the repo doesn’t have', async () => {
    expect(await github.listFolders('sirmeili/widget', 'no-such-folder')).toEqual([]);
  });

  it('lists recent commits for a path, newest first', async () => {
    const commits = await github.listCommits('sirmeili/widget', 'plugins/a');

    expect(commits.map((c) => c.sha)).toEqual(['ccc3333', 'aaa1111']);
    expect(commits[0]).toEqual({
      sha: 'ccc3333',
      message: 'Tune plugin a',
      date: '2026-11-20T10:00:00Z',
      url: 'https://github.com/sirmeili/widget/commit/ccc3333',
    });
  });

  it('lists every commit between two days, newest first, with the paths each touched', async () => {
    const commits = await github.listCommitsBetween('sirmeili/widget', { since: '2026-11-10', until: '2026-11-20' });

    expect(commits).toEqual([
      {
        sha: 'ccc3333',
        message: 'Tune plugin a',
        date: '2026-11-20T10:00:00Z',
        url: 'https://github.com/sirmeili/widget/commit/ccc3333',
        paths: ['README.md', 'plugins/a/SKILL.md'],
      },
      {
        sha: 'bbb2222',
        message: 'Add plugin ab',
        date: '2026-11-10T10:00:00Z',
        url: 'https://github.com/sirmeili/widget/commit/bbb2222',
        paths: ['plugins/ab/SKILL.md'],
      },
    ]);
  });

  it('lists every commit when no days are given', async () => {
    const commits = await github.listCommitsBetween('sirmeili/widget', {});

    expect(commits.map((c) => c.sha)).toEqual(['ccc3333', 'bbb2222', 'aaa1111']);
    await expect(github.listCommitsBetween('sirmeili/unreadable', {})).rejects.toBeInstanceOf(RepoUnreadableError);
  });

  it('limits how many commits it lists', async () => {
    const commits = await github.listCommits('sirmeili/widget', 'plugins/a', { limit: 1 });

    expect(commits.map((c) => c.sha)).toEqual(['ccc3333']);
  });

  it('lists issues with their labels, body and comments, leaving out pull requests', async () => {
    const issues = await github.listIssues('sirmeili/meilabs-dev');

    expect(issues.map((i) => i.number)).toEqual([7, 12]);
    expect(issues[1]).toMatchObject({
      number: 12,
      state: 'closed',
      stateReason: 'completed',
      labels: ['suggestion', 'kind:course'],
      author: 'visitor1',
      comments: [{ author: 'sirmeili', body: 'Became: https://meilabs.dev/courses/x', createdAt: '2026-11-21T09:00:00Z' }],
    });
  });

  it('lists only issues with a given label', async () => {
    const issues = await github.listIssues('sirmeili/meilabs-dev', { label: 'kind:course' });

    expect(issues.map((i) => i.number)).toEqual([12]);
  });

  it('lists only issues with a label that starts with a prefix', async () => {
    const issues = await github.listIssues('sirmeili/widget', { labelPrefix: 'wayfinder:' });

    expect(issues.map((i) => i.number)).toEqual([1, 2]);
  });

  it('lists only closed issues, or only open ones', async () => {
    expect((await github.listIssues('sirmeili/widget', { state: 'closed' })).map((i) => i.number)).toEqual([1, 3, 4]);
    expect((await github.listIssues('sirmeili/widget', { state: 'open' })).map((i) => i.number)).toEqual([2]);
  });

  it('lists open pull requests with the branch each comes from', async () => {
    const pulls = await github.listPullRequests('sirmeili/widget', { state: 'open' });

    expect(pulls).toEqual([
      {
        number: 6,
        title: 'Add a journal draft',
        state: 'open',
        headRef: 'journal/2026-11-30-note',
        url: 'https://github.com/sirmeili/widget/pull/6',
      },
    ]);
  });

  it('lists the files a pull request changes', async () => {
    expect(await github.listPullRequestFiles('sirmeili/widget', 6)).toEqual(['entries/2026-11-30-hello.md']);
  });

  it('reads a file as it is on a branch', async () => {
    expect(await github.readFile('sirmeili/widget', 'entries/2026-11-30-hello.md', { ref: 'journal/2026-11-30-note' })).toBe(
      '---\ntitle: Hello\n---\n',
    );
    expect(await github.readFile('sirmeili/widget', 'entries/2026-11-30-hello.md')).toBeNull();
  });

  it('reads a file’s bytes, as they are, on a branch', async () => {
    const bytes = await github.readFileBytes('sirmeili/widget', 'hardware/part.stl', { ref: 'main' });
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect([...bytes!]).toEqual([0x00, 0xff, 0x80, ...Buffer.from('solid\n')]);
    expect(await github.readFileBytes('sirmeili/widget', 'hardware/part.stl')).toBeNull();
    expect(await github.readFileBytes('sirmeili/widget', 'hardware/none.stl', { ref: 'main' })).toBeNull();
  });

  it('throws RepoUnreadableError reading bytes from a repo it can’t read', async () => {
    await expect(github.readFileBytes('sirmeili/unreadable', 'meilabs.yaml')).rejects.toBeInstanceOf(RepoUnreadableError);
  });

  it('lists a repo’s releases newest first, leaving out drafts', async () => {
    expect(await github.listReleases('sirmeili/widget')).toEqual([
      { tag: 'v0.2.0', date: '2026-11-15T12:00:00Z', url: 'https://github.com/sirmeili/widget/releases/tag/v0.2.0' },
      { tag: 'v0.1.0', date: '2026-11-05T12:00:00Z', url: 'https://example.com/widget/0.1.0' },
    ]);
  });

  it('lists a repo’s languages, most code first', async () => {
    expect(await github.listLanguages('sirmeili/widget')).toEqual(['TypeScript', 'CSS', 'Shell']);
  });

  it('lists no releases and no languages for a repo without those files', async () => {
    expect(await github.listReleases('sirmeili/secret-lab')).toEqual([]);
    expect(await github.listLanguages('sirmeili/secret-lab')).toEqual([]);
  });

  it('dates a repo’s first commit from its oldest commit, or null when it has none', async () => {
    expect(await github.firstCommitDate('sirmeili/widget')).toBe('2026-11-01T10:00:00Z');
    expect(await github.firstCommitDate('sirmeili/secret-lab')).toBeNull();
  });

  it('refuses releases, languages and first commit on a repo it can’t read', async () => {
    await expect(github.listReleases('sirmeili/unreadable')).rejects.toBeInstanceOf(RepoUnreadableError);
    await expect(github.listLanguages('sirmeili/unreadable')).rejects.toBeInstanceOf(RepoUnreadableError);
    await expect(github.firstCommitDate('sirmeili/unreadable')).rejects.toBeInstanceOf(RepoUnreadableError);
  });

  it('lists an issue’s sub-issues in the order its issues.json entry links them, with how far along their own are and their milestone', async () => {
    expect(await github.listSubIssues('sirmeili/gizmo', 1)).toEqual([
      { number: 3, title: 'M1 Wiring', state: 'closed', url: 'https://github.com/sirmeili/gizmo/issues/3', subIssues: { total: 0, completed: 0 }, milestone: 1 },
      { number: 2, title: 'Dark mode', state: 'open', url: 'https://github.com/sirmeili/gizmo/issues/2', subIssues: { total: 2, completed: 1 }, milestone: null },
    ]);
  });

  it('lists no sub-issues for an issue that links none', async () => {
    expect(await github.listSubIssues('sirmeili/gizmo', 3)).toEqual([]);
  });

  it('fails, naming the issue, for an issue the repo doesn’t have', async () => {
    await expect(github.listSubIssues('sirmeili/gizmo', 99)).rejects.toThrow('sirmeili/gizmo#99');
  });

  it('refuses sub-issues on a repo it can’t read', async () => {
    await expect(github.listSubIssues('sirmeili/unreadable', 1)).rejects.toBeInstanceOf(RepoUnreadableError);
  });

  it('lists a repo’s milestones, open and closed, lowest number first, counting the issues and pull requests in issues.json each holds, as GitHub does', async () => {
    expect(await github.listMilestones('sirmeili/gizmo')).toEqual([
      { number: 1, title: 'M1 First light', state: 'open', openIssues: 2, closedIssues: 2, url: 'https://github.com/sirmeili/gizmo/milestone/1' },
      { number: 2, title: 'M0 Breadboard', state: 'closed', openIssues: 0, closedIssues: 1, url: 'https://github.com/sirmeili/gizmo/milestone/2' },
    ]);
  });

  it('lists no milestones for a repo without a milestones.json', async () => {
    expect(await github.listMilestones('sirmeili/widget')).toEqual([]);
  });

  it('refuses milestones on a repo it can’t read', async () => {
    await expect(github.listMilestones('sirmeili/unreadable')).rejects.toBeInstanceOf(RepoUnreadableError);
  });
});

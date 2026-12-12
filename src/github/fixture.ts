// Fixture GitHub source: serves the same calls from files on disk, for
// fixture builds and the PR check. Layout, under the fixture folder:
//
//   repos/<owner>/<name>/repo.json      {"visibility": "public" | "private"}
//                                       No repo.json = the repo can't be read.
//   repos/<owner>/<name>/files/<path>   the repo's files, as they are
//   repos/<owner>/<name>/commits.json   [{sha, message, date, paths: [...], url?}]
//                                       (on the default branch)
//   repos/<owner>/<name>/issues.json    [{number, title, body?, state, stateReason?, labels?,
//                                         author, url?, createdAt, closedAt?, isPullRequest?,
//                                         comments?: [{author, body, createdAt}],
//                                         subIssues?: [number, ...], milestone?: number}]
//                                       subIssues links an issue's sub-issues, in order,
//                                       to other issues in the same file; milestone puts
//                                       it in a milestone in milestones.json
//   repos/<owner>/<name>/milestones.json [{number, title, state, url?}] (any order); each
//                                       one's issue counts are the issues.json entries in it,
//                                       pull requests included, as GitHub counts them
//   repos/<owner>/<name>/pulls.json     [{number, title, state, headRef, url?, files?: [path, ...]}]
//   repos/<owner>/<name>/branches/<branch>/<path>
//                                       a file as it is on a branch (readFile or
//                                       readFileBytes with a ref)
//   repos/<owner>/<name>/releases.json  [{tag, date, url?, draft?}] (any order; drafts left out)
//   repos/<owner>/<name>/languages.json {"<language>": <bytes of code>, ...}, as GitHub answers
//
// A repo's first commit is the oldest in commits.json.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_COMMIT_LIMIT,
  MissingIssueError,
  RepoUnreadableError,
  type Commit,
  type GitHubSource,
  type Issue,
  type Milestone,
  type PullRequest,
  type Release,
  type SubIssue,
  type Visibility,
} from './types.ts';

interface FixtureCommit extends Omit<Commit, 'url'> {
  url?: string;
  paths: string[];
}

type FixtureIssue = Partial<Issue> & Pick<Issue, 'number' | 'title' | 'state' | 'author' | 'createdAt'> & {
  isPullRequest?: boolean;
  /** Numbers of its sub-issues, in order, in the same file. */
  subIssues?: number[];
  /** The number of the milestone it's in, in milestones.json. */
  milestone?: number;
};

type FixtureMilestone = Pick<Milestone, 'number' | 'title' | 'state'> & { url?: string };

type FixtureRelease = Omit<Release, 'url'> & { url?: string; draft?: boolean };

type FixturePullRequest = Omit<PullRequest, 'url'> & { url?: string; files?: string[] };

export function createFixtureGitHubSource(dir: string): GitHubSource {
  const repoDir = (repo: string) => path.join(dir, 'repos', ...repo.split('/'));

  async function readText(file: string): Promise<string | null> {
    try {
      return await readFile(file, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async function readJson<T>(file: string, fallback: T): Promise<T> {
    const text = await readText(file);
    return text === null ? fallback : (JSON.parse(text) as T);
  }

  async function visibility(repo: string): Promise<Visibility> {
    const meta = await readJson<{ visibility?: Visibility } | null>(path.join(repoDir(repo), 'repo.json'), null);
    if (!meta) throw new RepoUnreadableError(repo, 'no repo.json in the fixture');
    return meta.visibility ?? 'public';
  }

  /** Where a readable repo's file is on disk: on the default branch (files/), or on `ref`. */
  async function fileOnBranch(repo: string, filePath: string, ref?: string): Promise<string> {
    await visibility(repo);
    const root = ref ? path.join(repoDir(repo), 'branches', ...ref.split('/')) : path.join(repoDir(repo), 'files');
    return path.join(root, filePath);
  }

  /** A readable repo's pulls.json ([] when there's none). */
  async function pulls(repo: string): Promise<FixturePullRequest[]> {
    await visibility(repo);
    return readJson<FixturePullRequest[]>(path.join(repoDir(repo), 'pulls.json'), []);
  }

  /** What's directly inside a readable repo's folder; [] when there's no such folder. */
  async function folderEntries(repo: string, folder: string) {
    await visibility(repo);
    return readdir(path.join(repoDir(repo), 'files', folder), { withFileTypes: true }).catch((e) => {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as NodeJS.ErrnoException).code === 'ENOTDIR') return [];
      throw e;
    });
  }

  return {
    getVisibility: visibility,

    async readFile(repo, filePath, opts = {}) {
      return readText(await fileOnBranch(repo, filePath, opts.ref));
    },

    async readFileBytes(repo, filePath, opts = {}) {
      try {
        return new Uint8Array(await readFile(await fileOnBranch(repo, filePath, opts.ref)));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw e;
      }
    },

    async listPullRequests(repo, opts = {}) {
      return (await pulls(repo))
        .filter((p) => !opts.state || opts.state === 'all' || p.state === opts.state)
        .sort((a, b) => a.number - b.number)
        .map((p) => ({
          number: p.number,
          title: p.title,
          state: p.state,
          headRef: p.headRef,
          url: p.url ?? `https://github.com/${repo}/pull/${p.number}`,
        }));
    },

    async listPullRequestFiles(repo, number) {
      return [...((await pulls(repo)).find((p) => p.number === number)?.files ?? [])].sort();
    },

    async listFolders(repo, folder) {
      return (await folderEntries(repo, folder)).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    },

    async listFiles(repo, folder) {
      return (await folderEntries(repo, folder)).filter((d) => d.isFile()).map((d) => d.name).sort();
    },

    async listCommits(repo, forPath, opts = {}) {
      await visibility(repo);
      const prefix = forPath.replace(/\/+$/, '');
      const touches = (p: string) => prefix === '' || p === prefix || p.startsWith(`${prefix}/`);
      const commits = await readJson<FixtureCommit[]>(path.join(repoDir(repo), 'commits.json'), []);
      return commits
        .filter((c) => c.paths.some(touches))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, opts.limit ?? DEFAULT_COMMIT_LIMIT)
        .map((c) => ({
          sha: c.sha,
          message: c.message,
          date: c.date,
          url: c.url ?? `https://github.com/${repo}/commit/${c.sha}`,
        }));
    },

    async listCommitsBetween(repo, { since, until }) {
      await visibility(repo);
      const commits = await readJson<FixtureCommit[]>(path.join(repoDir(repo), 'commits.json'), []);
      return commits
        .filter((c) => (!since || c.date.slice(0, 10) >= since) && (!until || c.date.slice(0, 10) <= until))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((c) => ({
          sha: c.sha,
          message: c.message,
          date: c.date,
          url: c.url ?? `https://github.com/${repo}/commit/${c.sha}`,
          paths: [...c.paths].sort(),
        }));
    },

    async listReleases(repo) {
      await visibility(repo);
      const releases = await readJson<FixtureRelease[]>(path.join(repoDir(repo), 'releases.json'), []);
      return releases
        .filter((r) => !r.draft)
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => ({ tag: r.tag, date: r.date, url: r.url ?? `https://github.com/${repo}/releases/tag/${r.tag}` }));
    },

    async listLanguages(repo) {
      await visibility(repo);
      const bytes = await readJson<Record<string, number>>(path.join(repoDir(repo), 'languages.json'), {});
      return Object.keys(bytes).sort((a, b) => bytes[b] - bytes[a]);
    },

    async firstCommitDate(repo) {
      await visibility(repo);
      const commits = await readJson<FixtureCommit[]>(path.join(repoDir(repo), 'commits.json'), []);
      return commits.map((c) => c.date).sort()[0] ?? null;
    },

    async listSubIssues(repo, number) {
      await visibility(repo);
      const issues = await readJson<FixtureIssue[]>(path.join(repoDir(repo), 'issues.json'), []);
      const byNumber = new Map(issues.map((i) => [i.number, i]));
      const parent = byNumber.get(number);
      if (!parent) throw new MissingIssueError(repo, number);
      const linked = (i: FixtureIssue) =>
        (i.subIssues ?? []).map((n) => {
          const sub = byNumber.get(n);
          if (!sub) throw new Error(`the fixture's ${repo}#${i.number} links a missing sub-issue #${n}`);
          return sub;
        });
      return linked(parent).map((i): SubIssue => {
        const own = linked(i);
        return {
          number: i.number,
          title: i.title,
          state: i.state,
          url: i.url ?? `https://github.com/${repo}/issues/${i.number}`,
          subIssues: { total: own.length, completed: own.filter((s) => s.state === 'closed').length },
          milestone: i.milestone ?? null,
        };
      });
    },

    async listMilestones(repo) {
      await visibility(repo);
      const milestones = await readJson<FixtureMilestone[]>(path.join(repoDir(repo), 'milestones.json'), []);
      const issues = await readJson<FixtureIssue[]>(path.join(repoDir(repo), 'issues.json'), []);
      const count = (number: number, state: 'open' | 'closed') =>
        issues.filter((i) => i.milestone === number && i.state === state).length;
      return milestones
        .map((m): Milestone => ({
          number: m.number,
          title: m.title,
          state: m.state,
          openIssues: count(m.number, 'open'),
          closedIssues: count(m.number, 'closed'),
          url: m.url ?? `https://github.com/${repo}/milestone/${m.number}`,
        }))
        .sort((a, b) => a.number - b.number);
    },

    async listIssues(repo, opts = {}) {
      await visibility(repo);
      const issues = await readJson<FixtureIssue[]>(path.join(repoDir(repo), 'issues.json'), []);
      return issues
        .filter((i) => !i.isPullRequest)
        .filter((i) => !opts.label || (i.labels ?? []).includes(opts.label))
        .filter((i) => !opts.labelPrefix || (i.labels ?? []).some((l) => l.startsWith(opts.labelPrefix!)))
        .filter((i) => !opts.state || opts.state === 'all' || i.state === opts.state)
        .sort((a, b) => a.number - b.number)
        .map((i) => ({
          number: i.number,
          title: i.title,
          body: i.body ?? '',
          state: i.state,
          stateReason: i.stateReason ?? null,
          labels: i.labels ?? [],
          author: i.author,
          url: i.url ?? `https://github.com/${repo}/issues/${i.number}`,
          createdAt: i.createdAt,
          closedAt: i.closedAt ?? null,
          comments: i.comments ?? [],
        }));
    },
  };
}

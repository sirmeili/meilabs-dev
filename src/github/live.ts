// Live GitHub source: the REST API.
//
// Tokens: `token` (GITHUB_TOKEN in Actions, `gh auth token` locally) is tried
// first; when GitHub answers 401/403/404, the call is retried with
// `privateToken`, the fine-grained read-only token for the Owner's private
// repos. Releases, languages, the first commit, files in a folder,
// sub-issues and milestones are tested against answers recorded from GitHub
// (tests/github-source/live-source.test.ts); the other reads are checked by
// running the real build.
import {
  DEFAULT_COMMIT_LIMIT,
  MissingIssueError,
  RepoUnreadableError,
  type Commit,
  type GitHubSource,
  type Issue,
  type IssueComment,
  type Milestone,
  type PullRequest,
  type Release,
  type SubIssue,
  type TouchedCommit,
  type Visibility,
} from './types.ts';

const API = 'https://api.github.com';
/** What GitHub answers for a repo our tokens can't see (or that doesn't exist). */
const UNREADABLE = [401, 403, 404];

export interface LiveGitHubOptions {
  token?: string;
  privateToken?: string;
}

interface ApiUser { login: string }
interface ApiIssue {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  state_reason: Issue['stateReason'];
  labels: ({ name?: string } | string)[];
  user: ApiUser | null;
  html_url: string;
  created_at: string;
  closed_at: string | null;
  comments: number;
  pull_request?: unknown;
}
interface ApiComment { user: ApiUser | null; body: string | null; created_at: string }
interface ApiPull { number: number; title: string; state: 'open' | 'closed'; html_url: string; head: { ref: string } }
interface ApiRelease { tag_name: string; draft: boolean; published_at: string | null; html_url: string }
interface ApiSubIssue {
  number: number;
  title: string;
  state: 'open' | 'closed';
  html_url: string;
  sub_issues_summary?: { total: number; completed: number };
  milestone?: { number: number } | null;
}
interface ApiMilestone {
  number: number;
  title: string;
  state: 'open' | 'closed';
  open_issues: number;
  closed_issues: number;
  html_url: string;
}
interface ApiCommit {
  sha: string;
  html_url: string;
  commit: { message: string; author: { date: string } | null; committer?: { date: string } | null };
}

export function createLiveGitHubSource({ token, privateToken }: LiveGitHubOptions): GitHubSource {
  const tokens = [token, privateToken].filter((t): t is string => Boolean(t));
  if (tokens.length === 0) tokens.push(''); // unauthenticated: public repos only, low rate limit

  async function request(url: string, accept = 'application/vnd.github+json'): Promise<Response> {
    let last: Response | undefined;
    for (const t of tokens) {
      const headers: Record<string, string> = { Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' };
      if (t) headers.Authorization = `Bearer ${t}`;
      last = await fetch(url, { headers });
      if (!UNREADABLE.includes(last.status)) return last;
    }
    return last!;
  }

  async function failed(res: Response, what: string): Promise<never> {
    throw new Error(`GitHub ${what} failed: ${res.status} ${await res.text()}`);
  }

  /** Every page of a list endpoint in `repo`. Throws RepoUnreadableError when GitHub won't show the repo. */
  async function paged<T>(repo: string, url: string, what: string, unwrap: (body: unknown) => T[] = (body) => body as T[]): Promise<T[]> {
    const out: T[] = [];
    let next: string | null = url;
    while (next) {
      const res = await request(next);
      if (UNREADABLE.includes(res.status)) throw new RepoUnreadableError(repo, `GitHub answered ${res.status}`);
      if (!res.ok) await failed(res, what);
      out.push(...unwrap(await res.json()));
      next = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('link') ?? '')?.[1] ?? null;
    }
    return out;
  }

  async function getVisibility(repo: string): Promise<Visibility> {
    const res = await request(`${API}/repos/${repo}`);
    if (UNREADABLE.includes(res.status)) throw new RepoUnreadableError(repo, `GitHub answered ${res.status}`);
    if (!res.ok) await failed(res, `reading ${repo}`);
    const body = (await res.json()) as { private: boolean };
    return body.private ? 'private' : 'public';
  }

  /** What's directly inside a folder; [] when the repo has no such folder (or it's a file). */
  async function folderEntries(repo: string, folder: string): Promise<{ name: string; type: string }[]> {
    const encoded = folder.split('/').map(encodeURIComponent).join('/');
    const res = await request(`${API}/repos/${repo}/contents/${encoded}`);
    if (res.status === 404) {
      await getVisibility(repo); // throws if it's the repo, not the folder, we can't see
      return [];
    }
    if (!res.ok) await failed(res, `listing ${repo}/${folder}`);
    const body = (await res.json()) as { name: string; type: string }[] | { type: string };
    return Array.isArray(body) ? body : []; // a file, not a folder
  }

  /** GitHub's answer with a file's raw contents, or null when the repo has no such file. */
  async function rawFile(repo: string, filePath: string, ref?: string): Promise<Response | null> {
    const encoded = filePath.split('/').map(encodeURIComponent).join('/');
    const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const res = await request(`${API}/repos/${repo}/contents/${encoded}${query}`, 'application/vnd.github.raw+json');
    if (res.status === 404) {
      await getVisibility(repo); // throws if it's the repo, not the file, we can't see
      return null;
    }
    if (!res.ok) await failed(res, `reading ${repo}/${filePath}`);
    return res;
  }

  return {
    getVisibility,

    async listPullRequests(repo, opts = {}) {
      const raw = await paged<ApiPull>(repo, `${API}/repos/${repo}/pulls?state=${opts.state ?? 'all'}&per_page=100`, `listing pull requests in ${repo}`);
      return raw
        .map((p): PullRequest => ({ number: p.number, title: p.title, state: p.state, headRef: p.head.ref, url: p.html_url }))
        .sort((a, b) => a.number - b.number);
    },

    async listPullRequestFiles(repo, number) {
      const raw = await paged<{ filename: string }>(repo, `${API}/repos/${repo}/pulls/${number}/files?per_page=100`, `listing files of ${repo}#${number}`);
      return raw.map((f) => f.filename).sort();
    },

    async readFile(repo, filePath, opts = {}) {
      const res = await rawFile(repo, filePath, opts.ref);
      return res && res.text();
    },

    async readFileBytes(repo, filePath, opts = {}) {
      const res = await rawFile(repo, filePath, opts.ref);
      return res && new Uint8Array(await res.arrayBuffer());
    },

    async listFolders(repo, folder) {
      return (await folderEntries(repo, folder)).filter((e) => e.type === 'dir').map((e) => e.name).sort();
    },

    async listFiles(repo, folder) {
      return (await folderEntries(repo, folder)).filter((e) => e.type === 'file').map((e) => e.name).sort();
    },

    async listCommits(repo, forPath, opts = {}) {
      const limit = opts.limit ?? DEFAULT_COMMIT_LIMIT;
      const only = forPath ? `path=${encodeURIComponent(forPath)}&` : '';
      const res = await request(`${API}/repos/${repo}/commits?${only}per_page=${limit}`);
      if (UNREADABLE.includes(res.status)) throw new RepoUnreadableError(repo, `GitHub answered ${res.status}`);
      if (!res.ok) await failed(res, `listing commits in ${repo}`);
      const commits = (await res.json()) as ApiCommit[];
      return commits.slice(0, limit).map(
        (c): Commit => ({ sha: c.sha, message: c.commit.message, date: c.commit.author?.date ?? '', url: c.html_url }),
      );
    },

    async listCommitsBetween(repo, { since, until }) {
      const days = [since ? `since=${since}T00:00:00Z` : '', until ? `until=${until}T23:59:59Z` : ''].filter(Boolean);
      const listed = await paged<ApiCommit>(repo, `${API}/repos/${repo}/commits?${[...days, 'per_page=100'].join('&')}`, `listing commits in ${repo}`);
      // The list doesn't say which files a commit touched: each commit is read
      // once more for that, one at a time to stay clear of GitHub's abuse limits.
      const out: TouchedCommit[] = [];
      for (const c of listed) {
        const files = await paged<{ filename: string }>(
          repo,
          `${API}/repos/${repo}/commits/${c.sha}?per_page=100`,
          `reading commit ${c.sha} in ${repo}`,
          (body) => (body as { files?: { filename: string }[] }).files ?? [],
        );
        out.push({
          sha: c.sha,
          message: c.commit.message,
          // Dated as GitHub filters them: by when they were committed.
          date: c.commit.committer?.date ?? c.commit.author?.date ?? '',
          url: c.html_url,
          paths: files.map((f) => f.filename).sort(),
        });
      }
      return out;
    },

    async listReleases(repo) {
      const raw = await paged<ApiRelease>(repo, `${API}/repos/${repo}/releases?per_page=100`, `listing releases in ${repo}`);
      return raw
        .filter((r) => !r.draft && r.published_at)
        .map((r): Release => ({ tag: r.tag_name, date: r.published_at!, url: r.html_url }))
        .sort((a, b) => b.date.localeCompare(a.date));
    },

    async listLanguages(repo) {
      const res = await request(`${API}/repos/${repo}/languages`);
      if (UNREADABLE.includes(res.status)) throw new RepoUnreadableError(repo, `GitHub answered ${res.status}`);
      if (!res.ok) await failed(res, `listing languages in ${repo}`);
      const bytes = (await res.json()) as Record<string, number>;
      return Object.keys(bytes).sort((a, b) => bytes[b] - bytes[a]);
    },

    async firstCommitDate(repo) {
      // One commit per page, so the last page holds the first commit: two
      // requests whatever the history's length.
      const first = await request(`${API}/repos/${repo}/commits?per_page=1`);
      if (UNREADABLE.includes(first.status)) throw new RepoUnreadableError(repo, `GitHub answered ${first.status}`);
      if (first.status === 409) return null; // "Git Repository is empty."
      if (!first.ok) await failed(first, `listing commits in ${repo}`);
      const last = /<([^>]+)>;\s*rel="last"/.exec(first.headers.get('link') ?? '')?.[1];
      let page = first;
      if (last) {
        page = await request(last);
        if (UNREADABLE.includes(page.status)) throw new RepoUnreadableError(repo, `GitHub answered ${page.status}`);
        if (!page.ok) await failed(page, `listing commits in ${repo}`);
      }
      const commits = (await page.json()) as ApiCommit[];
      const oldest = commits.at(-1);
      return oldest ? oldest.commit.author?.date ?? oldest.commit.committer?.date ?? null : null;
    },

    async listSubIssues(repo, number) {
      const raw = await paged<ApiSubIssue>(
        repo,
        `${API}/repos/${repo}/issues/${number}/sub_issues?per_page=100`,
        `listing sub-issues of ${repo}#${number}`,
      ).catch(async (e) => {
        if (!(e instanceof RepoUnreadableError)) throw e;
        await getVisibility(repo); // throws if it's the repo, not the issue, we can't see
        throw new MissingIssueError(repo, number);
      });
      return raw.map((i): SubIssue => ({
        number: i.number,
        title: i.title,
        state: i.state,
        url: i.html_url,
        subIssues: { total: i.sub_issues_summary?.total ?? 0, completed: i.sub_issues_summary?.completed ?? 0 },
        milestone: i.milestone?.number ?? null,
      }));
    },

    // GitHub's open_issues and closed_issues count a milestone's pull requests
    // too, and that's wanted: a pull request in a milestone shows its work has
    // started, so it counts towards the milestone's status like an issue.
    async listMilestones(repo) {
      const raw = await paged<ApiMilestone>(repo, `${API}/repos/${repo}/milestones?state=all&per_page=100`, `listing milestones in ${repo}`);
      return raw
        .map((m): Milestone => ({
          number: m.number,
          title: m.title,
          state: m.state,
          openIssues: m.open_issues,
          closedIssues: m.closed_issues,
          url: m.html_url,
        }))
        .sort((a, b) => a.number - b.number);
    },

    async listIssues(repo, opts = {}) {
      const label = opts.label ? `&labels=${encodeURIComponent(opts.label)}` : '';
      const state = opts.state ?? 'all';
      const raw = await paged<ApiIssue>(repo, `${API}/repos/${repo}/issues?state=${state}&per_page=100${label}`, `listing issues in ${repo}`);
      const labelName = (l: ApiIssue['labels'][number]) => (typeof l === 'string' ? l : l.name ?? '');
      const issues = await Promise.all(
        raw
          .filter((i) => !i.pull_request)
          // GitHub can't filter on part of a label, so the prefix is applied here.
          .filter((i) => !opts.labelPrefix || i.labels.some((l) => labelName(l).startsWith(opts.labelPrefix!)))
          .map(async (i): Promise<Issue> => {
            const comments = i.comments
              ? (await paged<ApiComment>(repo, `${API}/repos/${repo}/issues/${i.number}/comments?per_page=100`, `listing comments on ${repo}#${i.number}`))
                  .map((c): IssueComment => ({ author: c.user?.login ?? '', body: c.body ?? '', createdAt: c.created_at }))
              : [];
            return {
              number: i.number,
              title: i.title,
              body: i.body ?? '',
              state: i.state,
              stateReason: i.state_reason ?? null,
              labels: i.labels.map(labelName).filter(Boolean),
              author: i.user?.login ?? '',
              url: i.html_url,
              createdAt: i.created_at,
              closedAt: i.closed_at,
              comments,
            };
          }),
      );
      return issues.sort((a, b) => a.number - b.number);
    },
  };
}

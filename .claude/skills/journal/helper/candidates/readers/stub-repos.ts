// The repos that Project and Prototype stubs name (projects/*.yaml,
// prototypes/*.yaml), one commit per candidate:
//
// - from a local clone under --clones when there is one: a folder (or a
//   folder one level down) with a remote whose URL names the repo on GitHub.
//   Its default branch is read (origin's HEAD, else main, master, HEAD);
// - else, for a repo not marked `private: true`, through the GitHub source;
// - else (private, no clone) it's listed as skipped.
//
// `private` is the stub's `private: true` (the build checks it against GitHub).
// The signals are `status-abandoned` for an abandoned Project and
// `verdict-refuted` for a refuted Prototype. For a public repo they come from
// the stub merged over the repo's meilabs file, as the build merges them; the
// meilabs file is the only file read, metadata and not code. A private clone
// gives commit metadata and paths only (spec #38, "Boundaries"), so a private
// repo's signals come from its stub alone. notes.project or notes.prototype
// names the stub. A revert and the commit it reverts are both flagged
// `revert`, as in this repo. Only the default branch is read, so abandoned
// branches in these repos aren't looked for.
import { realpathSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { RepoUnreadableError, type GitHubSource } from '../../../../../../src/github/index.ts';
import { readAllStubs, type Stub } from '../../../../../../src/projects/load.ts';
import { MEILABS_FILE, mergeStub } from '../../../../../../src/projects/model.ts';
import { fileAt, git, gitOk, logCommits, type LoggedCommit } from '../git.ts';
import { flagReverts } from '../reverts.ts';
import type { Candidate, Signal, Skipped, SourceReader } from '../types.ts';

/** "owner/name" (lowercase) from a GitHub remote URL: https, ssh or scp-like, with or without .git. */
function githubRepoOf(url: string): string | null {
  const m = /github\.com[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
}

/** Whether `dir` is the top of a git working tree (not just a folder inside one). */
const isRepo = (dir: string) =>
  gitOk(dir, 'rev-parse', '--show-toplevel') && path.resolve(git(dir, 'rev-parse', '--show-toplevel').trim()) === realpathSync(dir);

/** The repos (lowercase "owner/name") of the git folders in `clonesDir` and one level below, each with its folder. */
async function findClones(clonesDir: string | undefined): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  if (!clonesDir) return found;
  const subfolders = async (dir: string) =>
    (await readdir(dir, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory()).map((d) => path.join(dir, d.name));
  const REMOTE_URLS = '^remote\\..*\\.url$';
  const record = (dir: string) => {
    if (!isRepo(dir) || !gitOk(dir, 'config', '--get-regexp', REMOTE_URLS)) return;
    for (const line of git(dir, 'config', '--get-regexp', REMOTE_URLS).split('\n')) {
      const repo = githubRepoOf(line.split(' ').slice(1).join(' '));
      if (repo && !found.has(repo)) found.set(repo, dir);
    }
  };
  for (const dir of await subfolders(clonesDir)) {
    if (isRepo(dir)) record(dir);
    else for (const inner of await subfolders(dir)) record(inner);
  }
  return found;
}

function defaultBranch(dir: string): string {
  for (const ref of ['refs/remotes/origin/HEAD', 'refs/heads/main', 'refs/heads/master']) {
    if (gitOk(dir, 'rev-parse', '--verify', '--quiet', ref)) return ref;
  }
  return 'HEAD';
}

/** The repo's meilabs file, parsed; {} when it's missing or broken. Never called for a private repo. */
async function meilabsFile(stub: Stub, clone: string | undefined, github: GitHubSource): Promise<Record<string, unknown>> {
  let text: string | null = null;
  if (clone) {
    text = fileAt(clone, defaultBranch(clone), MEILABS_FILE);
  } else {
    text = await github.readFile(stub.repo, MEILABS_FILE).catch((e) => {
      if (e instanceof RepoUnreadableError) return null;
      throw e;
    });
  }
  try {
    const data = text === null ? null : parseYaml(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function signalsOf(fields: Record<string, unknown>, stub: Stub): Signal[] {
  if (stub.kind === 'project' && fields.status === 'abandoned') return ['status-abandoned'];
  if (stub.kind === 'prototype' && fields.verdict === 'refuted') return ['verdict-refuted'];
  return [];
}

const reader: SourceReader = {
  name: 'Project and Prototype repos',

  async read({ contentRoot, clonesDir, siteRepo, window, github }) {
    const clones = await findClones(clonesDir);
    const candidates: Candidate[] = [];
    const skipped: Skipped[] = [];
    // This repo's own history has its own reader; a repo named by two stubs is read once.
    const seen = new Set([siteRepo.toLowerCase()]);

    for (const stub of await readAllStubs(contentRoot)) {
      if (seen.has(stub.repo.toLowerCase())) continue;
      seen.add(stub.repo.toLowerCase());
      const isPrivate = stub.fields.private === true;
      const clone = clones.get(stub.repo.toLowerCase());
      const what = `${stub.repo} (${stub.file})`;
      if (!clone && isPrivate) {
        skipped.push({ what, reason: 'private, and no local clone' });
        continue;
      }

      let commits: LoggedCommit[];
      if (clone) {
        commits = logCommits(clone, defaultBranch(clone));
      } else {
        try {
          commits = (await github.listCommitsBetween(stub.repo, { since: window.start, until: window.end })).map((c) => {
            const [subject, ...body] = c.message.split('\n');
            return { sha: c.sha, date: c.date.slice(0, 10), subject, body: body.join('\n').trim(), paths: c.paths };
          });
        } catch (e) {
          if (!(e instanceof RepoUnreadableError)) throw e;
          skipped.push({ what, reason: 'can’t be read on GitHub, and no local clone' });
          continue;
        }
      }

      const fields = isPrivate ? stub.fields : mergeStub(await meilabsFile(stub, clone, github), stub.fields);
      const signals = signalsOf(fields, stub);
      const found = commits.map((c) => ({
        logged: c,
        candidate: {
          source: { commit: `${stub.repo}@${c.sha}` },
          date: c.date,
          repo: stub.repo,
          paths: [...c.paths].sort(),
          summary: c.subject,
          private: isPrivate,
          signals: [...signals],
          notes: stub.kind === 'project' ? { project: stub.id } : { prototype: stub.id },
        } satisfies Candidate,
      }));
      flagReverts(found.map(({ logged, candidate }) => ({ logged, signals: candidate.signals })));
      candidates.push(...found.map((f) => f.candidate));
    }
    return { candidates, skipped };
  },
};

export default reader;

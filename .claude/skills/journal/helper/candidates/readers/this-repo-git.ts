// This repo's own history, read with local git: the commits on main.
import { gitOk, logCommits } from '../git.ts';
import type { Candidate, SourceReader } from '../types.ts';

/** /journal's own output: a commit that only touches Entries isn't work to write up. */
const onlyEntries = (paths: string[]) => paths.length > 0 && paths.every((p) => p.startsWith('entries/'));

const reader: SourceReader = {
  name: 'this repo’s git history',

  async read({ contentRoot, siteRepo }) {
    const main = gitOk(contentRoot, 'rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main') ? 'origin/main' : 'main';
    const candidates: Candidate[] = logCommits(contentRoot, main)
      .filter((c) => !onlyEntries(c.paths))
      .map((c) => ({
        source: { commit: `${siteRepo}@${c.sha}` },
        date: c.date,
        repo: siteRepo,
        paths: c.paths,
        summary: c.subject,
        // The site is built and deployed from this repo, so it's public.
        private: false,
        signals: [],
      }));
    return { candidates };
  },
};

export default reader;

// Closed wayfinder tickets in this repo (any `wayfinder:*` label), through the
// GitHub source, dated by the day they closed.
import type { SourceReader } from '../types.ts';

const reader: SourceReader = {
  name: 'closed wayfinder issues',

  async read({ github, siteRepo }) {
    const issues = await github.listIssues(siteRepo, { labelPrefix: 'wayfinder:', state: 'closed' });
    return {
      candidates: issues
        .filter((i) => i.closedAt)
        .map((i) => ({
          source: { issue: `${siteRepo}#${i.number}` },
          date: i.closedAt!.slice(0, 10),
          repo: siteRepo,
          paths: [],
          summary: i.title,
          // The site is built and deployed from this repo, so it's public.
          private: false,
          signals: [],
        })),
    };
  },
};

export default reader;

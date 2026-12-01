// Reverts, in any repo's commits: a commit is a revert when its subject starts
// with `Revert "` (as git and GitHub write it) or its body says "This reverts
// commit <sha>". Both it and the commit it names, when that one was read too,
// are flagged `revert`.
import type { LoggedCommit } from './git.ts';
import type { Signal } from './types.ts';

/** The sha a revert names in its body ("This reverts commit <sha>."), if it names one. */
const revertedSha = (c: LoggedCommit) => /This reverts commit ([0-9a-f]{7,40})/.exec(c.body)?.[1];

const isRevert = (c: LoggedCommit) => c.subject.startsWith('Revert "') || revertedSha(c) !== undefined;

/** Adds `revert` to the signals of each revert and of each commit a revert names. */
export function flagReverts(commits: { logged: LoggedCommit; signals: Signal[] }[]): void {
  const flag = (signals: Signal[]) => {
    if (!signals.includes('revert')) signals.push('revert');
  };
  for (const { logged, signals } of commits) {
    if (!isRevert(logged)) continue;
    flag(signals);
    const reverted = revertedSha(logged);
    const target = reverted && commits.find(({ logged: l }) => l.sha.startsWith(reverted));
    if (target) flag(target.signals);
  }
}

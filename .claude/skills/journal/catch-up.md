# /journal catch-up

Entries for the work no Entry covers yet. The Owner may pass `--since <YYYY-MM-DD>` to look from a fixed day. Ask one question at a time, and use "Writing an Entry" in `SKILL.md` for each file and every proposal.

1. **Find the Sources.**

   ```
   node .claude/skills/journal/helper/candidates.ts [--since <date>] [--clones <folder>]
   ```

   Before running it, ask the Owner which folder holds their local clones of other repos (e.g. `~/src`), and pass it as `--clones`; skip it if they have none. Besides this repo, the helper reads the repo each `projects/` and `prototypes/` stub names: from its clone when there is one, else through GitHub when it's public. A private repo with no clone is skipped.

   It prints JSON: `window` (the days looked at and how the start was chosen), `sources` (every uncovered Source in the window: its ref, date, repo, paths, summary, `private`, `signals`, sometimes `notes`: `branch`, or `project`/`prototype` naming the stub its repo belongs to) and `skipped` (what it couldn't look at, and why). Learning work comes back too: a new Learning record, or one changed to superseded (signal `superseded`, with `notes.supersededBy`), as a `record:` Source; a new Lesson as the commit that added it, with `notes.lesson`. Both carry `notes.track`, and `notes.area` when they name one. A ref listed twice is one Source: cite it once. Tell the Owner the window and anything skipped. With no Sources, say so and go on to "Check the drafts" in `SKILL.md` with no drafts.

2. **Group the Sources into Threads.** A Thread is one story: Sources that touch the same paths or part of the site, a branch's commits (`notes.branch`), a revert with the commit it reverts, a wayfinder issue with the commits that carried it out. A superseded record goes with the record that replaced it (`notes.supersededBy`). A Source belongs to one Thread. A Thread ends on its newest Source's date.

3. **Propose at most about 5 Threads**, milestones and dead ends first, then the rest by how much happened. For each, show:
   - a one-line name and the `kind` you'd propose, with its reason;
   - its date range and repos;
   - its Sources, each as its summary and ref, with any signals;
   - "from a private source" when any Source has `private: true`.

   Propose `dead-end` outright when a Source has the `revert`, `abandoned-branch`, `status-abandoned` or `verdict-refuted` signal. Never propose it because work went quiet. A `superseded` record is a change of mind, not a dead end: name it as one in the Thread’s one-line name. Say how many more Threads there were beyond the ones shown: they stay uncovered for a later run.

   A Source with the `course-status-change` signal is a Course whose `status` the Owner changed by hand (`notes.from` → `notes.to`). It is its own Thread. When it moved to `finished` or `abandoned`, make the ending offer of `course.md` for it here: a `milestone` or a `dead-end` Entry citing the Course, written only if the Owner says yes. Any other move needs no Entry; show it, and leave it uncovered.

4. **Let the Owner choose** before any interviewing: for each Thread, keep, skip or merge it with another. Skipped Threads stay uncovered; note each one, with its Sources, for the PR body.

5. **Interview each kept Thread**, in the order shown, with the steps of `note.md` from step 1 ("What happened"), opening with the Thread's evidence. Differences from `note`:
   - `sources:` lists every Source of the Thread, written as the helper printed the ref. The Owner may drop some; dropped ones stay uncovered.
   - `date` is the day the Thread ended, not the run date. `written:` is still the run date.
   - Suggest an `about:` ref from a Source's `notes.project` or `notes.prototype`, and a record's or Lesson's Track and Area: `{track: <notes.track>}`, `{area: <notes.area>}`. "None" is still a valid answer.
   - For a `superseded` record, ask what changed their mind.
   - **A private Thread** (any Source with `private: true`): leave repo names, paths, commit messages and code out of the title and body unless the Owner says them in their own answers. Its commits still go in `sources:` as `commit: owner/repo@sha`, so they count as covered: the repo's name is already public through its stub, and the site never shows a private commit.

   After each Thread, carry on with the next kept one; the Owner can stop at any point.

6. **PR body.** In each draft's section, add a line `Thread: <its one-line name>` above `Kind:`, and for a private Thread a line `From a private source.` under it. The PR is on a public repo: never copy code, file contents, paths or commit messages from a private repo into it, and name a private Thread's Sources by ref only. After the drafts, add:

   ```
   ## From private Threads

   - `entries/<file>.md`

   ## Private repos not read

   - <owner/repo>: no local clone      (each `skipped` entry whose reason starts with "private")

   ## Skipped Threads

   - <one-line name>: <its Sources' refs>

   ## Not looked at

   - <what>: <reason>      (the rest of the helper's `skipped`)
   ```

   Leave out a section that would be empty.

Then go on to "Check the drafts" in `SKILL.md`.

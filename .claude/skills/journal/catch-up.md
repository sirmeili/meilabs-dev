# /journal catch-up

Entries for the work no Entry covers yet. The Owner may pass `--since <YYYY-MM-DD>` to look from a fixed day. Ask one question at a time, and use "Writing an Entry" in `SKILL.md` for each file and every proposal.

**Backfill slice.** A run whose `--since` falls in the backfill's range ("Range" in `backfill.md`: on or after its start, and on or before its end once it has one) is a backfill slice. Read `backfill.md` first, and follow each step's "In a backfill slice" note: they put `backfill.md`'s plan in place of your own ranking. The slice runs from `--since` to the end of that calendar month, or to the backfill's end if sooner. Without `--since`, check "Closing the backfill" at the end of this file before step 1.

1. **Find the Sources.**

   ```
   node .claude/skills/journal/helper/candidates.ts [--since <date>] [--clones <folder>]
   ```

   Before running it, ask the Owner which folder holds their local clones of other repos (e.g. `~/src`), and pass it as `--clones`; skip it if they have none. Besides this repo, the helper reads the repo each `projects/` and `prototypes/` stub names: from its clone when there is one, else through GitHub when it's public. A private repo with no clone is skipped. From a private repo's clone it reads commit metadata and paths only, never files: its Project's `status` or Prototype's `verdict` comes from its stub alone. In these repos a revert and the commit it reverts are flagged `revert`, as in this one; only their default branch is read, so their abandoned branches are never flagged.

   It prints JSON: `window` (the days looked at and how the start was chosen), `sources` (every uncovered Source in the window: its ref, date, repo, paths, summary, `private`, `signals`, sometimes `notes`: `branch`, or `project`/`prototype` naming the stub its repo belongs to), `skipped` (what it couldn't look at, and why) and `courseStatusChanges` (every Course status change in the window, `{course, date, from, to}`, covered or not; the uncovered ones are in `sources` too, with the `course-status-change` signal). Learning work comes back too: a new Learning record, or one changed to superseded (signal `superseded`, with `notes.supersededBy`), as a `record:` Source; a new Lesson as the commit that added it, with `notes.lesson`. Both carry `notes.track`, and `notes.area` when they name one. A commit that edits a record or a Lesson in any other way comes back as a plain commit. A ref listed twice is one Source: cite it once. Tell the Owner the window and anything skipped. With no Sources, say so and go on to "Check the drafts" in `SKILL.md` with no drafts.

   In a backfill slice, also tell the Owner the slice, and each Thread of `backfill.md`'s list starting in it whose repo the helper didn't read (no stub in `projects/` or `prototypes/`, or in `skipped`): that Thread waits until its repo is read. A planned Entry that needs no Sources (a "where it started" Entry) doesn't wait. With no Sources but such an Entry still to write, go on to step 2.

2. **Group the Sources into Threads.** A Thread is one story: Sources that touch the same paths or part of the site, a branch's commits (`notes.branch`), a revert with the commit it reverts, a wayfinder issue with the commits that carried it out. A superseded record goes with the record that replaced it (`notes.supersededBy`). A Source belongs to one Thread. A Thread ends on its newest Source's date.

   In a backfill slice, start from `backfill.md`'s list: each Source that belongs to a listed Thread goes to it, across repos where the list says so. A Thread belongs to the slice its first Source falls in, so it's taken whole, with its Sources after the slice. Leave out Sources of Threads that start after the slice: they wait for their own slice. Group the remaining Sources as above.

   Give every Thread a level with `backfill.md`'s rule ("The rule"), in every run: deep or light, or skip in a backfill slice. There, a listed Thread takes the list's level. Outside a backfill slice, a Thread the rule would skip is light: the Owner decides in step 4 whether it's kept. The level decides the interview (step 5) and goes in the run's body part (step 6).

3. **Propose at most about 5 Threads**, milestones and dead ends first, then the rest by how much happened. For each, show:
   - a one-line name and the `kind` you'd propose, with its reason;
   - its level, deep or light;
   - its date range and repos;
   - its Sources, each as its summary and ref, with any signals;
   - "from a private source" when any Source has `private: true`.

   Propose `dead-end` outright when a Source has the `revert`, `abandoned-branch`, `status-abandoned` or `verdict-refuted` signal. Never propose it because work went quiet. The helper flags `abandoned-branch` only on a branch that is on origin, isn't `journal/*`, isn't merged into main even as a squash, and whose last commit is more than 30 days before the window's end with commits on main since. A local-only branch (paused work, an agent's worktree) or a quieter one is in `skipped` as not merged yet, never a dead end. A `superseded` record is a change of mind, not a dead end: name it as one in the Thread’s one-line name. Say how many more Threads there were beyond the ones shown: they stay uncovered for a later run.

   In a backfill slice, the order comes from `backfill.md`, not from the ranking above: deep Threads, then light ones, each in the list's order, with an unlisted Thread after the listed ones of its level. Show each Thread's level and the Entries the list plans for it. Skip-level Threads aren't proposed: name them, and note them with their Sources for the body part as skipped. A deep Thread is one proposal however many Entries it becomes.

   A planned Entry with no Sources has nothing to make it covered, so check for it before proposing it: it's written when an Entry about the same Project and dated as the list says is in `entries/` (the batch's earlier runs included) or in an open PR from a `journal/` branch:

   ```
   gh pr list --state open --json headRefName,files --jq '.[] | select(.headRefName | startswith("journal/")) | .headRefName + " " + (.files[].path | select(startswith("entries/")))'
   git fetch origin <branch> && git show FETCH_HEAD:<path>
   ```

   A Source with the `course-status-change` signal is a Course whose `status` the Owner changed by hand (`notes.from` → `notes.to`). It is its own Thread. Only an Entry citing the Course and dated on or after the change covers it: an older Entry citing the same Course was written before the change, so the change still comes back. When it moved to `finished` or `abandoned`, make the ending offer of `course.md` for it here: a `milestone` or a `dead-end` Entry citing the Course, written only if the Owner says yes. Any other move needs no Entry; show it, and leave it uncovered.

4. **Let the Owner choose** before any interviewing: for each Thread, keep, skip or merge it with another. Skipped Threads stay uncovered; note each one, with its Sources, for the body part.

5. **Interview each kept Thread**, in the order shown, with the steps of `note.md` from step 1 ("What happened"), opening with the Thread's evidence. Differences from `note`:
   - `sources:` lists every Source of the Thread, written as the helper printed the ref. The Owner may drop some; dropped ones stay uncovered.
   - `date` is the day the Thread ended, not the run date. `written:` is still the run date.
   - Suggest an `about:` ref from a Source's `notes.project` or `notes.prototype`, and a record's or Lesson's Track and Area: `{track: <notes.track>}`, `{area: <notes.area>}`. "None" is still a valid answer.
   - For a `superseded` record, ask what changed their mind.
   - **A private Thread** (any Source with `private: true`): leave repo names, paths, commit messages and code out of the title and body unless the Owner says them in their own answers. Its commits still go in `sources:` as `commit: owner/repo@sha`, so they count as covered: the repo's name is already public through its stub, and the site never shows a private commit.

   The level decides the interview, in every run:
   - **Deep:** in place of "What happened", ask these four, one at a time, each with follow-ups: what did you expect, what happened, what would you do differently, what did it teach you. Then, when `backfill.md` plans several Entries for the Thread or the answers tell more than one story, propose the split: each part's title, `kind`, end date and Sources. Split only where the Owner confirms that split. Each part is its own Entry, dated by the day its part ended, and each of the Thread's Sources goes in one part.
   - **Light:** one or two questions, for an Entry of a paragraph or two.

   In a backfill slice, also:
   - **"Where it started":** from the Owner's memory, dated as `backfill.md` says. `sources: []` is fine; cite a Source only when the Owner names one.
   - When the Anthropic course is in `courses/`, ask whether it shaped the Thread; if it did, cite it as a `course:` Source.

   After each Thread, carry on with the next kept one; the Owner can stop at any point.

6. **Body part.** In the run's body part (`SKILL.md`, section 6), in each draft's section, add a line `Thread: <its one-line name>` above `Kind:`, a line `Level: <deep | light>` under it, and for a private Thread a line `From a private source.` under that. The PR is on a public repo: never copy code, file contents, paths or commit messages from a private repo into it, and name a private Thread's Sources by ref only. After the drafts, add:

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

   In a backfill slice, mark each skip-level Thread `(skip)` under "Skipped Threads", and add:

   ```
   ## Backfill slice

   <slice start> to <slice end>.

   ## Waiting for their repo

   - <Thread>: <owner/repo>, <no stub | private, no local clone>
   ```

Then go on to "Check the drafts" in `SKILL.md`.

## Closing the backfill

The backfill ends the day before the first normal `catch-up`. When a run has no `--since` and `backfill.md`'s "Ends" is still "open", this is that run. Tell the Owner the backfill would end on the day before the run date, and ask whether to close it:

- **Yes:** replace "open" with that date in `backfill.md`, and carry on from step 1. The run commits this change on the batch even with no drafts, and its body part ends with:
  ```
  ## Backfill closed

  The backfill ends on <date>.
  ```
- **No** (the backfill isn't finished): go on to "Check the drafts" in `SKILL.md` with no drafts, and suggest the next backfill slice.

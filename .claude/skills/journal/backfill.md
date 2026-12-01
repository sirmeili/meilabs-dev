# The backfill

The plan for Entries about the work from before meilabs.dev, as decided in [Grilling: which threads the backfill goes deeper on](https://github.com/sirmeili/meilabs-dev/issues/21). `catch-up.md` says when a run is a backfill slice and how it uses this file. Read the plan from here, not from the issue.

## Range

- **Starts:** 2026-10-02.
- **Ends:** open.

"Open" means no normal `catch-up` (one without `--since`) has run yet. The backfill ends the day before the first one; that run writes the date here in place of "open" (`catch-up.md`, "Closing the backfill").

The range runs in month-sized slices, oldest first: 2026-10-02 to 2026-10-31, then each calendar month, the last one ending on the end date. A slice may take several runs: the cap of about 5 proposals per run stays, and reruns are fine at any time, since `sources:` stop covered Sources from being proposed twice. #21 expected October to take about 7 Entries and November about 16 (3–4 runs).

## The rule

Each Thread is **deep**, **light** or **skip**:

- **Deep** if the Thread is (a) a dead end or pivot, **or** (b) the first use of an agentic tool or technique.
- **Light** if it's (c) a milestone of something with a page on the site and neither (a) nor (b).
- (d) "Would an employer ask about this?" breaks ties.
- **Skip** everything else: chores, forks, one-off config, repos with only a commit or two.
- Going quiet isn't a dead end. Only an **abandoned** Thread counts as (a).

The list below applies the rule to every Thread #21 could see. A Thread not on it (meiProjects, for example: #21 couldn't read it) is judged at run time with the rule.

## Levels

- **Deep:** the longer interview: what you expected, what happened, what you'd do differently, what it taught you. It may become several Entries, and the Owner confirms each split.
- **Light:** one or two questions, giving a short Entry of a paragraph or two.
- **Skip:** no Entry. Its Sources stay uncovered, so a later `--since` run can still pick them up.

## The list

| Thread | Level | Entries |
|---|---|---|
| **meiRemote: where it started** (10-02 → 11-04) | Deep | "Where it started" (`note`, from memory: local experiments with nothing saved, ending at the first commit; dated 10-17), then the build so far (active) |
| **rnet-bridge**: protocol PDF → spec → hardware pivot → 9-day wait → first contact → 48 h soak (10-21 → 11-07) | Deep | 1–2 |
| **Spec-and-progress, and moving off it** (cross-repo, 10-17 → 11-17) | Deep | (1) What spec-and-progress was good and bad at (`decision`): meiMuteMe and bucketeer shipped and used daily, but homebase drifted in a direction the Owner is unhappy with; agentic-labs as the template. (2) Moving to issues (`decision`): rollcall and homebase in the week of 11-13, saying plainly that other repos haven't moved and some are abandoned. A homebase rewrite gets its own Entry later, if it happens. |
| **ai-project-tracker** (10-22 → 10-25) | Deep | 1 `dead-end`, centred on "What it taught me" and what carried over. Linked from the method Thread, not folded in |
| **rollcall: start, sprint, guardrails** (10-31 → 11-22) | Deep | (1) Spec start plus the ~50-PR sprint (`milestone`), (2) the agent guardrails. Its move to issues is in the method Thread |
| **Starting /teach**: languages (11-19), testing-ai-written-code (11-22) | Deep | 1 |
| **meilabs.dev**: wayfinder, grilling, throwaway prototypes (11-25 →) | Deep | 1 |
| **meiskills**: the catalog, then mutation-testing skills used in rollcall the same day (11-28 → 11-29) | Deep | 1 |
| meiMuteMe (shipped, used daily) | Light | 1 |
| bucketeer (shipped, used daily) | Light | 1 |
| 3d-mockup-viewer (built in a day, reused by 3 repos) | Light | 1 |
| homebase (beyond the method Thread) | Light | 1 |
| meiHomepage (paused) | Light | 1 |
| discord-initiative-tracker + initiative-tracker: built for the Owner's brother, on hold until he can test it | Light | 1. It goes deep once it resumes and his feedback comes in |
| rollcall release engineering | Light | 1 |
| rollcall naming saga (Filament Tracker → Spoolhouse → RollCall) | Light | 1 |
| 3d-models: skill-driven CAD to a real test print | Light | 1 |
| meiProjects | Not read | Decided at run time with the rule above |
| Chores, forks, one-off config, pre-journey repos (homelab-cicd, wikijs-backup, HSPI) | Skip | none |

The dates are #21's reading of the history; the Sources the helper returns are what a run goes by.

### What the list implies for a run

- **Cross-repo Threads.** The method Thread (spec-and-progress, and moving off it) takes Sources from several repos. rollcall's and homebase's move to issues belongs to it, not to the rollcall or homebase Threads.
- **Links between Entries.** The method Thread's first Entry links to the ai-project-tracker Entry (`[<its title>](/entries/<its slug>/)`), so write the ai-project-tracker Entry first: in the same run, propose it before the method Thread.
- **"Where it started" Entries.** meiRemote's first Entry comes from memory. It may have `sources: []`: no Source before its date is needed. It's dated 10-17.
- **Private Threads.** meiRemote, meiMuteMe, ai-project-tracker, bucketeer, initiative-tracker, homebase and meiHomepage are private: scrub them as `catch-up.md` step 5 says, whether or not the helper flagged their Sources `private`.
- **The Anthropic course.** The Owner has started an Anthropic course. Once `/journal course` has created it in `courses/`, a backfill Entry it shaped cites it as a `course:` Source.
- **Project statuses.** #21 also recorded each Project's status for its repo's `meilabs.yaml`. Setting them isn't `/journal`'s job.

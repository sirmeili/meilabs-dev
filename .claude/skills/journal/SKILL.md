---
name: journal
description: Turn the Owner's work into draft Entries for meilabs.dev, collected in a batch that `/journal pr` opens as one PR. Modes - note, catch-up, course, pr.
disable-model-invocation: true
---

# /journal

You turn what the Owner tells you into **draft** Entries (`draft: true`), one commit per run on a **batch**: a branch `journal/<start-date>` that collects runs, each maybe in its own session, until `/journal pr` opens one PR for all of them. Each run pushes the batch, so its drafts are safe and the next session (here, in the cloud or on another machine) finds it. A branch with no PR runs no CI; a PR runs it on every push, which is why only `/journal pr` opens one. The batch's state lives in git, never in the conversation. An Entry is set to show on the site (`draft: false`) only on the Owner's explicit yes, and goes live only when the Owner merges the PR; you never merge. Opening the PR is a separate step: only `/journal pr` opens it, after asking. Terms (Owner, Entry, Source, Thread, Course) are as in `GLOSSARY.md`.

Run every command from the repo root.

## 1. Pick the mode

The mode is the first argument:

| Mode                          | What it does                                                                                          | Steps         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------- | ------------- |
| `note`                        | Turns something the Owner says now into one Entry.                                                    | `note.md`     |
| `catch-up [--since <date>]`   | Finds the work no Entry covers yet, proposes Threads, and interviews the Owner about the ones they keep. | `catch-up.md` |
| `course [<slug>]`             | Creates a Course, or updates `<slug>`'s status, dates or verdict; offers an Entry when it ends.        | `course.md`   |
| `pr`                          | Shows the open batch's drafts, and on the Owner's yes opens its one PR.                                | `pr.md`       |

With no mode, ask the Owner which one they mean, showing this table, and carry on with their answer. Any other mode isn't built yet: say so and stop.

## 2. Start the run

Note the branch you're on (`git branch --show-current`): the run switches back to it if it writes nothing. Then:

```
node .claude/skills/journal/helper/start.ts --mode <mode> [--new]
```

It refuses a working tree with changes, or with untracked files the open batch doesn't already hold byte for byte. Loose copies it does hold (a draft committed and pushed from another session) it removes, and says so on a later line: pass that on to the Owner. On a refusal, show the Owner its message and stop: no questions, no files. On success it has switched to the run's batch and printed it on its first line:

- `joined <branch>`: the open batch (a `journal/` branch, here or on origin, ahead of `main` with no PR), caught up with origin's copy and rebased onto `main` if it was behind. Tell the Owner this run joins it, with any further lines it printed (other open batches). Its earlier drafts are in `entries/`.
- `new <branch>`: a new batch from `main`, named for the run date.

Pass `--new` only when the Owner asks for a new batch. It refuses when the open batch can't be rebased cleanly or its local and origin copies have diverged, and when starting a new batch from a branch behind `main`; with `--mode pr`, when there's no open batch. The **run date** is today.

## 3. Run the mode

Read the mode's steps file (in this folder) and follow it. `pr.md` replaces steps 4 to 6. Every other mode ends with zero or more draft Entries written to `entries/`, each one shown to the Owner and confirmed, plus the notes the run's body part needs (section 6).

The Owner can stop at any point. Keep the drafts confirmed so far and go on to step 4 with those.

## 4. Check the drafts

```
npm run check:content
```

Fix by yourself anything mechanical in your own drafts: a field's shape, a date that differs from the filename, quoting in YAML, `about:` missing. Rerun until it passes.

Stop and ask the Owner about anything that needs judgement: an Area, Project, Course or Skill that doesn't exist, a broken ref, an error in a file you didn't write. Change content only with their answer.

A `pending-ref` warning is a draft's `about:` ref the Owner chose to link before it exists ("Pending refs" below): it passes. The same ref on a published Entry is a `broken-ref` error, and a Source that doesn't exist is an error on a draft too.

A `skill: journal` Source (or a new Skill) fails the check until the Skill is on `main`: the check reads Skills from GitHub's default branch.

## 5. Commit the run on the batch

With no drafts (and, in `course`, no Course change; in `catch-up`, no change to `backfill.md`), commit nothing: switch back to the branch you noted in step 2, delete the batch with `git branch -D <branch>` only when start printed `new`, and tell the Owner nothing was written.

Otherwise make **one** commit on the batch holding the run's files, with its body part (section 6) between marker lines. `/journal pr` rebuilds the PR body from these parts, so the markers must stand on lines of their own:

```
/journal <mode>, <run date>

<!-- journal:pr-body -->
<the run's body part>
<!-- /journal:pr-body -->
```

Write the message to a file and commit with `git commit --cleanup=verbatim -F <file>`, which keeps the part's `#` headings. Then push the batch, and open no PR:

```
git push --force-with-lease -u origin <branch>
```

(`--force-with-lease` because joining may have rebased the batch onto `main`; it still refuses to overwrite runs another session pushed meanwhile. If it refuses, tell the Owner and stop.) Tell the Owner the run is committed and pushed on the batch, that no PR exists yet, and that `/journal pr` opens it when they're ready.

## 6. The run's body part

One section per draft, in the order written:

```
## <title> (`entries/<file>.md`)

Kind: <kind>. Sources: <each Source, or "none">.
<"Pending refs: <each one>." when it has any.>

### Suggested edits
> <the Owner's text, exactly as written in the draft>

<your proposed replacement>
```

Leave out "Suggested edits" when there are none. A mode may add sections after the drafts.

## Writing an Entry

### The Owner's own words

The body is the Owner's answers, almost word for word. You may fix typos and punctuation, and join answers into paragraphs. That is all.

Every other change you'd make (rewording, cutting, reordering, a clearer phrase) goes in the run's body part as a suggested edit, never into the file.

Before writing a file, show the Owner the whole draft (frontmatter and body) and write it once they confirm it. Their corrections go in as they give them.

### Show on the site, or keep hidden

Once the Owner confirms a draft, ask: "When this is merged, show it on the site, or keep it hidden as a draft?" Write `draft: false` only on their explicit "show it"; anything else keeps `draft: true`. Don't say "publish": the Owner can mistake it for pushing, and this question never pushes or opens anything. An Entry with a pending ref stays hidden: say why instead of asking. Merging the PR is still what puts a shown Entry live.

### The file

The path comes from the helper, given the Entry's `date` and the confirmed title:

```
node .claude/skills/journal/helper/entry-path.ts --date <date> --title "<title>"
```

```yaml
---
title: <confirmed title>
date: <YYYY-MM-DD the Entry is about>
written: <run date>
kind: <note | milestone | dead-end | decision>
about: []
draft: true             # false only on the Owner's "show it": "Show on the site, or keep hidden"
sources: []
---
<body>
```

- `written:` is always the run date, even when it equals `date`.
- `about:` is always written, as `about: []` when empty. Refs go in flow form: `about: [{project: widget}, {area: agentic-engineering/evals}]`. Types: `project`, `prototype`, `track`, `area` (`<track>/<slug>`), `course`.
- `sources:` is a list, `sources: []` when empty:
  ```yaml
  sources:
    - url: https://example.com/talk
      title: The talk's title
      medium: talk            # only when the host's guess is wrong
    - commit: owner/repo@abc1234
    - issue: owner/repo#12
    - record: <track>/NNNN-<slug>
    - course: <slug>
    - skill: <skill>
  ```
- A `dead-end` Entry has two more fields, the Owner's answers to "why did it stop?" and "what did it teach you?". The failure banner shows them:
  ```yaml
  why: <why it stopped>
  taught: <what it taught them>
  ```
  Quote either with double quotes when it holds a `:` or starts with a YAML special character.

### Proposals the Owner confirms

Propose each of these and wait for the Owner's yes or their own version:

- **Title**: from the Owner's own phrasing, short.
- **`kind`**, with a one-line reason: `milestone` (something shipped or reached), `dead-end` (an approach stopped), `decision` (a choice made between options), `note` (anything else). Going quiet isn't a dead end.
- **`about:`** refs suggested from what they said and its Sources; "none" is a valid answer.
- **Pending refs.** When the Owner names a Track, Area, Project, Prototype or Course that doesn't exist (check `learning/`, `projects/`, `prototypes/`, `courses/`), offer two answers: "link it anyway (it must stay a draft until it exists)" or "none". A linked one is a **pending ref**: the Entry stays a draft, and the run's body part lists it.
- **A `skill:` Source** when the work used or built a Skill (one of meiskills' or a Repo skill, `/journal` included), so the Entry shows on that Skill's page. The id is the Skill's folder name, as in its `/skills/<id>/` page; the content check fails on one the site doesn't have.
- **A `url` Source's medium**: say what the host suggests (a video host gives `video`, a podcast host `podcast`, anything else a plain link; the host lists are in `src/entries/model.ts`) and ask if it's really a video, podcast, article, book or talk. Write `medium:` only when their answer differs from the host's guess.

### Corrections

A merged Entry stays exactly as it is. To correct one, write a new Entry whose body opens by linking to it:

```
This corrects [<old Entry's title>](/entries/<old slug>/).
```

The old slug is its filename without the date and `.md`.

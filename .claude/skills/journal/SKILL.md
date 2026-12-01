---
name: journal
description: Turn the Owner's work into draft Entries for meilabs.dev and open one PR of drafts. Modes - note, catch-up, course.
disable-model-invocation: true
---

# /journal

You turn what the Owner tells you into **draft** Entries (`draft: true`) and open one PR for the run. The Owner approves a draft by setting `draft: false` and merging; that is theirs alone, so every Entry you write stays a draft and you never merge. Terms (Owner, Entry, Source, Thread, Course) are as in `GLOSSARY.md`.

Run every command from the repo root.

## 1. Pick the mode

The mode is the first argument:

| Mode                          | What it does                                                                                          | Steps         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------- | ------------- |
| `note`                        | Turns something the Owner says now into one Entry.                                                    | `note.md`     |
| `catch-up [--since <date>]`   | Finds the work no Entry covers yet, proposes Threads, and interviews the Owner about the ones they keep. | `catch-up.md` |
| `course [<slug>]`             | Creates a Course, or updates `<slug>`'s status, dates or verdict; offers an Entry when it ends.        | `course.md`   |

With no mode, ask the Owner which one they mean, showing this table, and carry on with their answer. Any other mode isn't built yet: say so and stop.

## 2. Start the run

```
node .claude/skills/journal/helper/start.ts --mode <mode>
```

It refuses a working tree with changes or untracked files, and a branch behind `main`. On a refusal, show the Owner its message and stop: no questions, no files. On success it has switched to the run's own branch (`journal/<run-date>-<mode>`, suffixed if taken) and printed its name. The **run date** is today.

## 3. Run the mode

Read the mode's steps file (in this folder) and follow it. Each mode ends with zero or more draft Entries written to `entries/`, each one shown to the Owner and confirmed, plus the notes the PR body needs (section 6).

The Owner can stop at any point. Keep the drafts confirmed so far and go on to step 4 with those.

## 4. Check the drafts

```
npm run check:content
```

Fix by yourself anything mechanical in your own drafts: a field's shape, a date that differs from the filename, quoting in YAML, `about:` missing. Rerun until it passes.

Stop and ask the Owner about anything that needs judgement: an Area, Project, Course or Skill that doesn't exist, a broken ref, an error in a file you didn't write. Change content only with their answer.

A `skill: journal` Source (or a new Skill) fails the check until the Skill is on `main`: the check reads Skills from GitHub's default branch.

## 5. Commit and open the PR

With no drafts (and, in `course`, no Course change; in `catch-up`, no change to `backfill.md`), open no PR: switch back to the branch the run started from, delete the run's branch, and tell the Owner nothing was written.

Otherwise commit the drafts on the run's branch, push it, and open one PR against `main` under the Owner's `gh` login:

```
git push -u origin <branch>
gh pr create --base main --title "/journal <mode>, <run date>" --body-file <file>
```

Give the Owner the PR link. You never set `draft: false` and never merge.

## 6. The PR body

One section per draft, in the order written:

```
## <title> (`entries/<file>.md`)

Kind: <kind>. Sources: <each Source, or "none">.

### Suggested edits
> <the Owner's text, exactly as written in the draft>

<your proposed replacement>
```

Leave out "Suggested edits" when there are none. A mode may add sections after the drafts.

## Writing an Entry

### The Owner's own words

The body is the Owner's answers, almost word for word. You may fix typos and punctuation, and join answers into paragraphs. That is all.

Every other change you'd make (rewording, cutting, reordering, a clearer phrase) goes in the PR body as a suggested edit, never into the file.

Before writing a file, show the Owner the whole draft (frontmatter and body) and write it once they confirm it. Their corrections go in as they give them.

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
draft: true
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
- **A `skill:` Source** when the work used or built a Skill (one of meiskills' or a Repo skill, `/journal` included), so the Entry shows on that Skill's page. The id is the Skill's folder name, as in its `/skills/<id>/` page; the content check fails on one the site doesn't have.
- **A `url` Source's medium**: say what the host suggests (a video host gives `video`, a podcast host `podcast`, anything else a plain link; the host lists are in `src/entries/model.ts`) and ask if it's really a video, podcast, article, book or talk. Write `medium:` only when their answer differs from the host's guess.

### Corrections

A merged Entry stays exactly as it is. To correct one, write a new Entry whose body opens by linking to it:

```
This corrects [<old Entry's title>](/entries/<old slug>/).
```

The old slug is its filename without the date and `.md`.

# /journal course

Creates or updates one Course in `courses/<slug>.md`: `/journal course` creates one, `/journal course <slug>` updates that one. Ask one question at a time.

A Course has no draft state: merging the batch's PR approves it. Unlike an Entry, its verdict stays editable after merge.

## The file

```yaml
---
title: <title>
kind: <course | book | video-series | other>
provider: <who made it>
url: <its page>
status: <planned | in-progress | finished | abandoned>
started: <YYYY-MM-DD>     # once started
finished: <YYYY-MM-DD>    # once finished or abandoned: the day it ended
tracks: [<track slug>, ...]
why: <why it stopped>      # abandoned only
taught: <what it taught>   # abandoned only
---
<the verdict>
```

- Leave out `started`, `finished`, `why` and `taught` when they don't apply.
- `tracks:` holds slugs of folders in `learning/`; `[]` when none fits.
- The verdict is the Owner's own words, under the same limits as an Entry's body ("The Owner's own words" in `SKILL.md`): fix typos and punctuation, join answers into paragraphs, and put every other change in the run's body part as a suggested edit.
- `why:` and `taught:` drive the failure banner on an abandoned Course. Quote them as in an Entry.

## Create (`course`)

1. **Interview.** Ask for the title, then kind, provider, url, status, the day they started (unless `planned`), and the Tracks it belongs to (list the folders in `learning/`).
2. **Slug.** Propose a short kebab-case slug from the title. It must not already exist in `courses/`.
3. **Verdict.** Ask what they make of it so far. For `abandoned`, also ask why it stopped and what it taught them.
4. **Draft.** Show the whole file and write it once they confirm it.
5. **Ending.** When the status is `finished` or `abandoned`, make the ending offer below.

## Update (`course <slug>`)

1. Read `courses/<slug>.md`. If there's no such file, say so and list the slugs in `courses/`.
2. Ask what changes: status, dates, verdict, or other fields.
3. **Status.** Moving to `in-progress` sets `started:` (ask the day; the run date by default). Moving to `finished` or `abandoned` sets `finished:` the same way. Moving to `abandoned` also asks why it stopped and what it taught them.
4. **Verdict.** Their new words replace or extend the verdict, as they choose.
5. **Draft.** Show the whole changed file and write it once they confirm it.
6. **Ending.** When the status moved to `finished` or `abandoned`, make the ending offer.

## The ending offer

Ask whether they want an Entry about it: a `milestone` for `finished`, a `dead-end` for `abandoned`.

- **No:** write no Entry. The Course change is still committed on the batch.
- **Yes:** follow `note.md` from step 1 ("What happened"), with `kind` the one offered and `sources:` holding `- course: <slug>`. Its `date` is the day the Course ended (`finished:`). Propose `about: [{course: <slug>}]` too.

## The body part

With a Course change and no Entry, still commit the run on the batch (`SKILL.md`, step 5): the Course file is what it's for. Run `npm run check:content` first, as for drafts.

Before any draft sections, add:

```
## Course: <title> (`courses/<slug>.md`)

Created | Updated: <what changed, e.g. "status in-progress → finished, finished 2026-11-30">.

### Suggested edits
> <the Owner's verdict text>

<your proposed replacement>
```

Leave out "Suggested edits" when there are none.

Then go on to "Check the drafts" in `SKILL.md`.

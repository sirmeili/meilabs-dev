---
name: project-page
description: Put a Project on meilabs.dev - read its repo and Stub, build the Handoff its repo needs, and draft its Project page. Run as /project-page <id> [<section>...].
disable-model-invocation: true
---

# /project-page

You give a Project a full Project page: the Stub's `page:` block, its screenshots, its Sketch and, if the Owner wants one, its Wordmark. Where the Project's repo isn't set up for meilabs.dev yet, you build the Handoff that sets it up there. The Owner runs you when they choose; you never run on push. Terms (Owner, Project, Stub, meilabs file, Project page, Handoff, Surface, Sketch, Wordmark, Custom section, Model view, Milestone, Roadmap, Build log, Bench notes, Decision record) are as in `GLOSSARY.md`.

Run every command from the repo root.

What you never do:

- change another repo: its changes go through the Handoff;
- write what the build derives (Decision records, the Build log, releases, languages, `started`), unless the Owner asks for an override;
- invent data: what the repo can't answer, you ask the Owner;
- write a link into a private repo;
- touch `custom:` in a full run with no names: it leaves the Stub's Custom sections exactly as they are, and never lists them as missing. Custom sections are written only on a yes to the first full run's last question, or when `custom` or `custom-<anchor>` is named.

## The run

`/project-page <id> [<section>...]`. With no section names, the run fills only what's missing and leaves what's written alone. With names, it rewrites only those sections.

Put the checkout on the Project's branch only when the run will write in meilabs-dev: as the page phase starts. A run that only reads, or only builds the Handoff, leaves the checkout where it is.

```
git fetch origin
git switch project-page/<id> || git switch -c project-page/<id> origin/main
```

When the checkout is already on `project-page/<id>`, stay there. When it has changes of its own, ask the Owner before switching. When the branch already existed, run the read step's `check.ts` again on it, so the page phase works from the draft an earlier run left there.

### Re-runs

- **Names on a Project with no Stub:** tell the Owner there's no Stub yet, and offer the full run (`/project-page <id>`). Write nothing unless they take it.
- **A focused run** (one with names) reads only what its sections need, reads deeper when the Owner asks, and skips the Handoff phase unless `handoff` is named.
- **Each rewrite** is shown to the Owner as a diff before it's written.
- **A section a change makes stale** is reported and offered, and changed only on the Owner's yes.

### Section names

| Name              | Rewrites                                                                      |
| ----------------- | ----------------------------------------------------------------------------- |
| `tagline`         | tagline and kicker                                                            |
| `chips`           | part chips                                                                    |
| `links`           | extra links                                                                   |
| `spec`            | spec sheet rows                                                               |
| `steps`           | How it works                                                                  |
| `surfaces`        | Surface cards' text                                                           |
| `screenshots`     | the images only, no text                                                      |
| `sketch`          | the Sketch SVG and its screenshot boxes                                       |
| `wordmark`        | the Wordmark                                                                  |
| `bench`           | quote, paragraph and featured Decision records                                |
| `custom`          | the Custom sections as a group: list, add, reorder, remove                    |
| `custom-<anchor>` | that one Custom section, by its anchor on the page (the read step lists them) |
| `handoff`         | rebuilds the Handoff even when nothing's missing                              |

The Owner may say it in plain words ("update the wordmark", "redo the surfaces", "add a section of rendered models", "update the rendered-with section"): map them to these names, and ask when you can't tell which section they mean. Never guess.

### Phases

Run them in order. Read each step file (in this folder) only when its phase runs.

| Phase      | What it does                                                                                 | Steps      |
| ---------- | -------------------------------------------------------------------------------------------- | ---------- |
| 1. Read    | Reads the Project's repo and Stub, and reports what's missing.                               | `read.md`  |
| 2. Handoff | Builds the Handoff for what the repo is missing: milestones, `meilabs.yaml`, the `AGENTS.md` note. | `handoff.md` |
| 3. Page    | Drafts the `page:` block, Custom sections, screenshots, Sketch and Wordmark, and takes them through approval. | `page.md`, `custom.md`, `screenshots.md`, `sketch.md`, `wordmark.md`, then `approve.md` |

### The page phase's steps

This table is the one place that says which page step comes next. The steps run in its order. `page.md` always runs first; after each step, go to the next one below whose "Runs when" holds, and skip the rest.

| Step             | Runs when                                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| `page.md`        | always, first (it writes the text sections, or none)                                                                  |
| `custom.md`      | the Owner said yes to the first full run's last question, or `custom` or a `custom-<anchor>` is named                  |
| `screenshots.md` | `screenshots` is named or missing                                                                                     |
| `sketch.md`      | `sketch` is named or missing, or no names were given and the Stub has a Sketch (it checks it still draws the Surfaces) |
| `wordmark.md`    | `wordmark` is named or missing                                                                                        |
| `approve.md`     | this run wrote something, or the branch holds a draft not yet committed                                               |

When no step after `page.md` runs, tell the Owner there's nothing to write, and stop.

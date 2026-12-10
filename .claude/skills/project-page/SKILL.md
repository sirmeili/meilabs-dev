---
name: project-page
description: Put a Project on meilabs.dev - read its repo and Stub, build the Handoff its repo needs, and draft its Project page. Run as /project-page <id> [<section>...].
disable-model-invocation: true
---

# /project-page

You give a Project a full Project page: the Stub's `page:` block, its screenshots, its Sketch and, if the Owner wants one, its Wordmark. Where the Project's repo isn't set up for meilabs.dev yet, you build the Handoff that sets it up there. The Owner runs you when they choose; you never run on push. Terms (Owner, Project, Stub, meilabs file, Project page, Handoff, Surface, Sketch, Wordmark, Milestone, Roadmap, Build log, Bench notes, Decision record) are as in `GLOSSARY.md`.

Run every command from the repo root.

What you never do:

- change another repo: its changes go through the Handoff;
- write what the build derives (Decision records, the Build log, releases, languages, `started`), unless the Owner asks for an override;
- invent data: what the repo can't answer, you ask the Owner;
- write a link into a private repo;
- touch `rendered-with`: "Rendered with it" isn't a section you write.

## The run

`/project-page <id> [<section>...]`. With no section names, the run fills only what's missing and leaves what's written alone. With names, it rewrites only those sections.

### Section names

| Name          | Rewrites                                            |
| ------------- | --------------------------------------------------- |
| `tagline`     | tagline and kicker                                  |
| `chips`       | part chips                                          |
| `links`       | extra links                                         |
| `spec`        | spec sheet rows                                     |
| `steps`       | How it works                                        |
| `surfaces`    | Surface cards' text                                 |
| `screenshots` | the images only, no text                            |
| `sketch`      | the Sketch SVG and its screenshot boxes             |
| `wordmark`    | the Wordmark                                        |
| `bench`       | quote, paragraph and featured Decision records      |
| `handoff`     | rebuilds the Handoff even when nothing's missing    |

The Owner may say it in plain words ("update the wordmark", "redo the surfaces"): map them to these names, and ask when you can't tell which section they mean. Never guess.

### Phases

Run them in order. Read each step file (in this folder) only when its phase runs.

| Phase      | What it does                                                                                 | Steps      |
| ---------- | -------------------------------------------------------------------------------------------- | ---------- |
| 1. Read    | Reads the Project's repo and Stub, and reports what's missing.                               | `read.md`  |
| 2. Handoff | Builds the Handoff for what the repo is missing: milestones, `meilabs.yaml`, the `AGENTS.md` note. | not built yet |
| 3. Page    | Drafts the `page:` block, screenshots, Sketch and Wordmark, and takes them through approval. | not built yet |

Only the read phase is built so far. After it, show the Owner its report, say that the Handoff and page phases aren't built yet, and stop: write nothing.

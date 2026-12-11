# Phase 3: page

You draft the Stub's `page:` block from the Project's repo, ask the Owner only what the repo can't answer, and write the draft on the Project's branch. RollCall's Stub, `projects/rollcall.yaml`, is the worked example: match its shape and its voice.

The **sections** this phase writes are the text ones: `tagline`, `chips`, `links`, `spec`, `steps`, `surfaces` and `bench`. The Custom sections (`custom`, `custom-<anchor>`) are the Custom sections step's (`custom.md`), `screenshots` the screenshots step's (`screenshots.md`), `sketch` the Sketch step's (`sketch.md`), and `wordmark` the Wordmark step's (`wordmark.md`), in that order after this one.

## 1. Know which sections to write

First put the checkout on `project-page/<id>`, as `SKILL.md`'s run says.

- **No names:** the sections in the read step's `page.missing`. Every other section, and every line outside `page:`, stays exactly as it is.
- **Names:** only those sections, whether written or not.

When that leaves no text section to write, go to the next step as the end of this file says, when `custom`, a `custom-<anchor>`, `screenshots`, `sketch` or `wordmark` is named, or `screenshots`, `sketch` or `wordmark` is missing, or the Stub has a Sketch and no names were given; otherwise go straight to the approval step if the branch holds a draft not yet committed; otherwise tell the Owner there's nothing to write, and stop.

## 2. Read what the sections need

Read from the clone in scratch space. A full run reads all of it; a focused run reads only its sections' row, and reads deeper only when the Owner asks.

| Section    | Reads                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `tagline`  | the README's opening, the Stub's Surfaces (for the kind label), and `projects/*.yaml` here       |
| `chips`    | the repo's top-level parts (apps, packages, firmware, hardware), its releases and open milestones |
| `links`    | the README, the repo's homepage, releases, docs sites, demos                                     |
| `spec`     | the manifests (`package.json`, `pyproject.toml`, `Cargo.toml`, …), the README, deploy config      |
| `steps`    | the README's usage, and the code of the main flow people who use it go through                           |
| `surfaces` | the app's entry points and routes, the README                                                   |
| `bench`    | `docs/adr/` (or the meilabs file's `decisions:`), `AGENTS.md`, CI config, contributing docs      |

## 3. Draft

Draft every section first, then interview. Each section, with the build's schema (`src/projects/page.ts`) as the rule for its shape:

- **`surfaces`**: one card per way people use the Project (a web app, a phone app, a CLI, a piece of hardware): `name`, `kind` (as RollCall's `Browser`, `Android`, `ESP32 CYD`), a `body` of two or three sentences, and where the repo says them a `note`, a short `spec` of key/value rows and a `link`. Card text only: a Surface's `screenshot:` belongs to `screenshots`, so keep an existing one exactly as it is and write none.
- **`tagline`**: one line saying what the Project does for the people who use it, with the phrase that matters in `*asterisks*`. Its `kicker` is `Project // NN · <kind label>`:
  - `NN` is two digits, one more than the Stubs in `projects/*.yaml` (RollCall is `01`). A Stub that already has a kicker keeps its number.
  - The kind label sums up the Surfaces, as RollCall's `Hardware + software`.
- **`chips`**: one per part of the Project, lower case (`server`, `web app`, `scanner hw`), with `state` `Built`, `In progress` or `Planned`. A part with released or working code is `Built`; one under an open milestone is `In progress`; one only in the Roadmap or the docs is `Planned`.
- **`links`**: the buttons after "Repo on GitHub": releases, docs, a live demo, a 3D mockup. Each `label` is short; each `url` is `https://`.
- **`spec`**: four to six rows of the spec sheet: `Kind`, then one row per part's stack, then what it `Talks to`.
- **`steps`**: How it works, three steps through one use of the Project. Each has a one-word `title`, a `body` of one or two sentences, and a `footer` naming the step's input, output or actions.
- **`bench`**: a `quote` (the Owner's line about how it's built), a `paragraph` on how the work is done (issues, tests, agents, from `AGENTS.md` and CI), and `featured`, the numbers of four Decision records.

Draft only from what the repo shows. A section the repo says nothing about goes to the interview, never filled with a guess.

What stays out of the draft:

- what the build derives: Decision records, the Build log, releases, languages, `started`, and every field outside `page:`. The Owner may ask for an override; it goes in the field the build reads, never in `page:`.
- `custom:`, the Custom sections: they're `custom.md`'s. Leave any the Stub has exactly as they are here, and never list them as missing.
- for a private repo (`private: true`): any URL into it, `github.com/<owner>/<name>` and `raw.githubusercontent.com/<owner>/<name>` alike, in any field.

## 4. Interview

Ask one question at a time, after drafting. Skip a question whose section isn't being written.

Always ask:

1. **Surfaces:** "Which of these should the page show?", listing your proposed Surfaces. Redraft the kicker's kind label from the answer.
2. **Tagline:** two or three options; the Owner picks one or writes their own.
3. **Bench quote:** two or three options, the same way.
4. **Featured Decision records:** your four, by number and title, each with a line on why.

Ask only when the repo doesn't say:

- a part chip's state;
- outside links (no links is an answer);
- anything else a section needs and the repo can't tell you.

Ask last, on a Project's first full run only (there was no Stub before this run), and never on a re-run:

- **Anything else:** "Anything this page should say that no section has a place for?" "No" is a full answer: a page with no Custom sections is finished. A yes goes to `custom.md`, after this step writes the Stub.

## 5. Write the Stub

**No Stub yet:** create `projects/<id>.yaml` and the image folder `projects/<id>/` (with a `.gitkeep` until it holds an image). Start the Stub as RollCall's does:

```yaml
# <Name>: its fields come from <owner/name>/meilabs.yaml. The page:
# block is how its Project page is presented; its images are in projects/<id>/.
repo: <owner/name>
private: true          # only when the read step says the repo is private
page:
  ...
```

**A Stub already there:** change only the sections being written, in place, in the order RollCall's Stub uses (kicker, tagline, chips, links, spec, steps, surfaces, bench). `custom:`, when the Stub has it, comes after `bench`. Leave its comments, its other sections and their formatting as they are. On a run with names, show each section's change as a diff, and write it once the Owner says yes.

YAML: fold long bodies with `>-`; quote a value holding `: `, as RollCall's footers do.

Then check it:

```
npm run check:content
```

Fix every error in the sections you wrote. An error elsewhere, report to the Owner. When the error is `missing-meilabs-file`, the repo has no `meilabs.yaml` yet: the page can't build until the Handoff's lands there. Tell the Owner, leave the draft on `project-page/<id>` uncommitted, and stop: `/project-page <id>` once it's merged finds the draft there and goes to approval.

## 6. Say what's gone stale

When a section you wrote makes another stale, tell the Owner and offer to update it; change it only on their yes. For example:

- a Surface added or removed: the kicker's kind label, and the Sketch;
- a Surface added: its screenshot (`screenshots`);
- a part added: the chips and the spec.

Then, when the Owner said yes to the first-run question, or `custom` or a `custom-<anchor>` is named, read `custom.md` and follow it: it goes on as this paragraph says next. Otherwise, when `screenshots` is named or missing, read `screenshots.md` and follow it. Otherwise read `sketch.md` and follow it: it knows when there's nothing for it to do, and goes on to the Wordmark and approval steps.

# Phase 1: read

You find out what the Project's repo and Stub already have, and what's missing.

## 1. Check the Stub and the repo

```
node .claude/skills/project-page/helper/check.ts <id> [--repo <owner/name>]
```

The Stub (`projects/<id>.yaml`) names the repo. When there's no Stub, ask the Owner for the repo (`owner/name`) and pass it with `--repo`; don't guess it from the id.

It prints JSON:

```json
{
  "id": "<id>",
  "repo": "owner/name",
  "stub": true,
  "private": false,
  "handoff": { "missing": ["roadmap", "agents-note"] },
  "page": {
    "missing": ["sketch", "wordmark"],
    "custom": [{ "heading": "Rendered with it", "anchor": "custom-rendered-with-it", "layout": "cards" }]
  }
}
```

- `stub`: whether `projects/<id>.yaml` exists.
- `private`: whether the repo is private, by GitHub or by the Stub's `private: true`; `null` when neither can say.
- `handoff.missing`: what the repo lacks, of `meilabs-file`, `milestones` (GitHub milestones, or a written `build-log:` or `history:`), `roadmap`, `stats` and `agents-note` (the `### meilabs.dev` note in its `AGENTS.md`). `null` when the repo can't be read.
- `page.missing`: the parts the Stub's `page:` block doesn't write, of `tagline`, `chips`, `links`, `spec`, `steps`, `surfaces`, `screenshots`, `sketch`, `wordmark` and `bench`. A part whose image isn't in `projects/<id>/` counts as missing. A Surface left without a screenshot is the Owner's choice: `screenshots` is missing only when there are Surfaces and none has one. With no screenshots there's no Sketch, so `sketch` is missing only once there's a screenshot. `bench` is missing until its quote, paragraph and `featured` Decision records are all written.
- `page.custom`: the Stub's Custom sections, in Stub order, each with its `heading`, its `anchor` on the page and its `layout` (`cards`, `grid` or `prose`). The anchor is the page's own id for the section, and the name a later run calls it by (`/project-page <id> custom-rendered-with-it`). `[]` when the Stub has none or there's no Stub. Custom sections are never in `page.missing`: a page without them is complete. A `custom:` the build would reject is still listed from what's there: a section whose heading isn't text has `heading` and `anchor` `null` (it has no run name until its heading is fixed), and `layout` is as written, even one the build doesn't know, or `null` when it isn't text. `npm run check:content` reports the error.
- `unreadable`: there only when the repo can't be read, saying why.

When the repo is `unreadable`, tell the Owner why and ask them to grant this session access to it, or to point you at what you need. Don't go on without it.

## 2. Clone the repo into scratch space

The later phases read the repo's code, README, issues and design files. Clone it into your scratch space, never into meilabs-dev:

```
gh repo clone <owner/name> <scratch>/<name> -- --depth 50
```

For a private repo this uses the session's GitHub access. When the clone fails, tell the Owner as for an unreadable repo.

## 3. Report

Tell the Owner, in a few lines:

- whether there's a Stub, and whether the repo is private;
- the Handoff items missing, or that the repo is set up;
- the page parts missing, or that the page is complete;
- the Custom sections, each by heading and anchor ("Rendered with it: `custom-rendered-with-it`"), or that there are none. One with a `null` heading is "a section with no heading", with its layout, and the content check's error to fix.

Use the section names from `SKILL.md` for the page parts, so the Owner can name them in a later run.

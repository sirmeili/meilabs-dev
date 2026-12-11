# Phase 2: Handoff

You write the changes the Project's repo needs for its Project page, and deliver them to the Owner. You only read that repo: the Owner applies the Handoff there. Milestones are GitHub milestones (`docs/adr/0001-milestones-are-github-milestones.md`).

## 1. Decide what it holds

From the read phase's `handoff.missing`:

- With `handoff` named, rebuild it in full: every item, set up or not. Milestones are the exception: for a repo that already has GitHub milestones, propose new ones only when the Owner asks for them.
- With other section names but not `handoff`, skip this phase.
- With no names, hand off only the missing items. When none are missing, skip this phase: the repo is set up.

The page waits for the Handoff: until the repo has milestones (or a written log), the Project page has no Build log. Never write `history:` or `build-log:` into the Stub to stand in.

## 2. Draft each item

Read `handoff-template.md` (in this folder) now: it's the Handoff's shape and each item's rules. Draft from the repo's clone and its issues, never from guesses.

1. **Milestones** (`milestones` missing). Read the repo's Milestones from what it has: the Roadmap issue and its sub-issues, a README Milestone table, codes in issue titles, specs and their tickets:

   ```
   gh issue list --repo <owner/name> --state all --limit 2000 --json number,title,state,milestone,labels
   gh api repos/<owner/name>/issues/<n>/sub_issues --paginate --jq '.[] | [.number, .state, .title] | @tsv'
   ```

   Draft the table as the template says: closed ones first for finished work, then open ones for the Roadmap's Milestones, each with its issues. Mark every judgement call. Then write the table as JSON, in creation order, in your scratch space, and turn it into the script:

   ```
   node .claude/skills/project-page/helper/handoff.ts --repo <owner/name> <scratch>/milestones.json
   ```

   `milestones.json` is `[{ "title": "M1 Server core", "state": "closed", "issues": [6, 7] }, ...]`. The helper refuses a table with an open milestone before a closed one, a title twice or an issue in two milestones, and says why: fix the table. The issues in the JSON are the issues in the Handoff's table, sub-issues included.

   When the repo has nothing to turn into milestones, draft a `build-log:` or `history:` for its `meilabs.yaml` instead, as the template says.
2. **`roadmap:`** (`roadmap` missing). The Roadmap issue's number: the one issue that lists the planned work in order. When there's none, or more than one could be, ask the Owner.
3. **`stats:`** (`stats` missing). Each stat from something the repo shows, with its source. When you find none, ask the Owner for them; with no answer, leave `stats:` out and say so.
4. **The `AGENTS.md` note** (`agents-note` missing), from the template.
5. **`meilabs.yaml` itself** (`meilabs-file` missing). The whole file: `name`, `summary`, `status` and the items above, each from the repo's README, or asked.
6. **3D Mockup Viewer manifests.** When the Stub already has a Surface or Custom section image of a physical model that the repo has no manifest for on `main`, draft the manifest now, as `model-views.md` (in this folder) says, as one more item in this Handoff. A model the page phase finds later goes in a second Handoff.
7. **The Wordmark** comes later: the page phase's Wordmark step (`wordmark.md`) adds it to this Handoff when it draws a new one.

Show the Owner the whole Handoff, and revise until they say it's right.

## 3. Deliver it

It goes to the Project's own repo or to the Owner: never into meilabs-dev's working tree, and never filed in any other repo, since a private repo's details stay with it.

- When `check` read the repo, ask the Owner whether to file it there as an issue. Reading it doesn't prove this session may file there, so on a yes, try:

  ```
  gh api repos/<owner/name>/issues -f title="<title>" -F body=@<scratch>/handoff.md --jq .html_url
  ```

  (`gh api`, not `gh issue create`: a cloud session may refuse the porcelain), and give the Owner the issue's link. When it fails, tell the Owner why, and deliver it as a file instead.
- Otherwise, on a no, or when filing failed, write it to `<scratch>/handoff-<id>.md` and give the Owner that full path.

Then go on to the page phase in `SKILL.md`.

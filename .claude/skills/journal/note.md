# /journal note

One Entry from something the Owner says now. Ask one question at a time, and use "Writing an Entry" in `SKILL.md` for the file and every proposal.

1. **What happened.** Ask what they want to record. Ask follow-ups until you could write the Entry from their words alone.
2. **Evidence.** Ask whether it's based on a link, commit or issue. "None" is fine: write `sources: []`. For a link, ask its title, then confirm its medium. For a commit or issue, get `owner/repo@sha` or `owner/repo#N`.
3. **Date.** The Entry's `date` is the run date unless the Owner names another day.
4. **Correction?** If it corrects an existing Entry, find that Entry in `entries/` and confirm it with the Owner; the body opens with the correction link.
5. **Proposals.** Propose the title, then the `kind` with its reason, then `about:` refs. Confirm each.
6. **Dead end.** For `dead-end`, ask why it stopped and what it taught them, and write the answers as `why:` and `taught:`. Ask both every time, even when step 1 seemed to answer them.
7. **Draft.** Get the path from `entry-path.ts`, show the full draft, and write it once confirmed. Then ask whether to show it on the site when merged or keep it hidden as a draft ("Show on the site, or keep hidden" in `SKILL.md`). Note any suggested edits for the run's body part.

Then ask whether there's another note. For each one, go back to step 1; when there isn't, go on to "Check the drafts" in `SKILL.md`.

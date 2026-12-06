# /journal pr

Opens the one PR for the open batch. Step 2 of `SKILL.md` has already switched to it (rebased onto `main` if it was behind); with no open batch it refused, so tell the Owner there's nothing to open and stop.

1. **Check.** Run `npm run check:content`. On an error, stop and show it to the Owner: fix it with their answer, as in step 4 of `SKILL.md`, and commit the fix on the batch. Note each `pending-ref` warning.

2. **Show the batch.**

   ```
   node .claude/skills/journal/helper/pr-body.ts > <a file outside the repo>
   ```

   It prints the PR body: the batch's Entries, each one "shown on the site when merged" or "hidden (stays a draft)", then every run's body part, oldest first. Show the Owner that list, each draft's suggested edits, any Course or `backfill.md` change, and each pending ref.

3. **Show on request.** The Owner may say "show <entry>" (or "publish <entry>"). Set its `draft: false` (an Entry with a pending ref must stay hidden until the item exists: say so), run the content check again, and commit it on the batch as `Show entries/<file>.md on the site`. Rebuild the body with `pr-body.ts`.

4. **Ask:** "Open the PR?" Anything but yes: stop, leaving the batch as it is for a later `/journal pr`.

5. **Open it.** Append `## Pending refs` with each one to the body when there are any. Then push the batch (it holds any "show" commits from step 3 and a rebase from step 1) and open the PR under the Owner's `gh` login:

   ```
   git push --force-with-lease -u origin <batch>
   gh pr create --base main --title "/journal, <batch>" --body-file <file>
   ```

   Give the Owner the PR link. The batch now has a PR, so the next run starts a new one. You never merge.

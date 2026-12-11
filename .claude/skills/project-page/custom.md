# Custom sections

You write the Stub's Custom sections, its `custom:` list: sections the Owner names and fills for this one Project, after the Surfaces on the page. Each has a `heading`, an optional `note`, a `layout` (`cards`, `grid` or `prose`) and its `items`. The build's schema, `src/projects/page.ts`, is the rule for every shape; `src/components/project-page/Custom*.astro` show how each looks.

Every item, image and description is real: from the Project's repo, the catalog or the Owner. You never invent one, and you never generate an image.

## 1. Know what to do

- **A yes to the first-run question** (`page.md`'s interview), or **`custom` and the Owner asks to add one:** a new section, from step 2.
- **`custom-<anchor>`:** that section, found by its anchor in the read step's `page.custom`. Go to step 7. When no section has that anchor, list the ones there are, and ask which the Owner means.
- **`custom` alone:** list the Custom sections in page order, each by heading, anchor and layout ("Rendered with it: `custom-rendered-with-it`, cards"), or say there are none. Then ask: "Add one, reorder them, or remove one?" (with none, only whether to add one; with one, add or remove). Add goes to step 2, reorder to step 8, remove to step 9; changing one goes to step 7.

## 2. Ask for the subject

Ask: "What's the section about, in a sentence?" The answer is what you search for. It isn't the heading.

## 3. Find the candidates

Search for material on the subject, in:

- **the clone:** example and sample files, galleries, docs and docs sites, the README's sections and images, repos it links to, releases;
- **the catalog:** the Stubs in `projects/*.yaml` and `prototypes/*.yaml` here, and the repos they name, for Projects and Prototypes that belong in the section.

List every candidate for the Owner, one line each: what it is, where you found it, and whether it has an image and a link. Ask: "Which of these go on the page, and in what order?" The page shows what the Owner picks, in their order, and nothing else. Never add a candidate they left out.

When you find nothing, ask the Owner for the items. When they have none, there's no section: write nothing, and say so.

## 4. Propose a layout

Propose one from the shape of the picked content, with one line on why, and let the Owner change it:

| Layout  | When                                                     |
| ------- | -------------------------------------------------------- |
| `cards` | each thing has an image, a few words and a link          |
| `grid`  | names with short values, like the Build log              |
| `prose` | a story in paragraphs                                    |

For example: "`cards`: each model has a render, a line on what it is and a page to open."

## 5. Draft

Draft the heading, the note and the items, then ask only for what the repo and the catalog didn't give you: a description, a link, an image. A gap the Owner can't fill stays out; nothing stands in for it.

- **Heading:** short, in sentence case, like "Rendered with it". It names this section only: the content check (step 6) catches one that repeats a fixed section's title or another Custom section's heading.
- **Note:** a count of the items ("4 models"), or none. Never a phrase.
- **`cards`:** each card is, by default, an image, then a `text` of one or two sentences with the phrase that matters in `*asterisks*`, then a `link`. The Owner may change a card's elements or their order.
- **`grid`:** one row per item, a `name` or a `link`, with a short `value` where there is one.
- **`prose`:** draft from the repo and from what the Owner tells you, and offer two or three options; the Owner picks one or writes their own. Their own words go in as they wrote them, in full. At most one image, with its `side`: right unless the Owner says left.

### Links

- Anything on meilabs.dev is a catalog link: `link: { project: <id> }` or `link: { prototype: <id> }`. Its name comes from the catalog, so never write a label for it.
- Anything else is an outside link, `link: { label, url }`, with a short label and an `https://` URL.
- Never a URL into a private repo: no `github.com/<owner>/<name>` or `raw.githubusercontent.com/<owner>/<name>` of a repo that is private.

### Images

Take each image from the first of these that has it:

1. **A file in the repo**, used as it is: a render, a gallery image, a docs screenshot.
2. **A file or URL the Owner gives you.**
3. **A live page you shoot** with the shoot helper, under the screenshots step's rules (`screenshots.md`): only demo or public data, never a real person's, nothing cut off, and each shot looked at by you before you keep it.

   ```
   node .claude/skills/project-page/helper/shoot.ts <url> --out <scratch>/shots --name <file> --theme light --width 1280 --scale 2
   ```

When none has it, the item has no image. Never generate one.

Each image goes in the image folder, `projects/<id>/`, named as the screenshots step's step 4 says. Its `alt` says what it shows, always. Give it a `caption` only where the caption says something the card or paragraph doesn't.

## 6. Place, check and show it

**Placement:** with no other Custom sections, the new one goes at the end. With others, list them (as in step 1) and ask where it goes.

Write the draft into the Stub's `custom:`, which comes after `bench` in `page:`. Fold long text with `>-`, and quote a value holding `: `. Then, before the Owner sees it, check it:

```
npm run check:content
```

Fix every error in what you wrote:

- `duplicate-heading`: the heading repeats a fixed section's title or another Custom section's. Pick another.
- `broken-ref`: a catalog link names no Project or Prototype in the catalog.
- `missing-image`: an image the section names isn't in `projects/<id>/`.
- `invalid-page-block`: the section's shape isn't one the schema allows.
- `private-repo-leak`: a link into a private repo. Take it out.

Report an error elsewhere to the Owner.

Then show the Owner the diff (`git diff -- projects/<id>.yaml`, or the whole file for a new Stub), with each image added, by file name. Revise for each change they ask, checking again before you show it. Until they say yes, the draft is only a proposal: nothing is committed, and a no to the whole section puts back what was there.

## 7. Update one

For `custom-<anchor>`, ask: "What should change in <heading>?" Change only that, and keep the rest of the section as it was approved.

Look again for material on the section's subject (step 3), such as models rendered since it was written, and offer what's new as additions; add it only on the Owner's yes. Redraft the whole section only when they ask.

A new heading is a new anchor, so a new run name: tell the Owner the new one.

Check and show it as in step 6.

## 8. Reorder

List the sections as in step 1, numbered, and ask for the new order. Move whole sections in `custom:`, changing nothing inside any of them and nothing else in the Stub: the diff shows only sections moving. A section's anchor comes from its heading, so it keeps its run name.

Run `npm run check:content` and fix what it reports in what you moved. Show the diff (`git diff -- projects/<id>.yaml`) and the new order by heading, and ask: "Reorder them like this?" On a no, put back the order that was there.

## 9. Remove

Remove a section only when the Owner asks for that section by name: its heading or its anchor. "Remove one" or "clean these up" names none: list the sections as in step 1 and ask which. Never pick one yourself, and remove only the ones named.

For each section to remove, ask the images helper what its removal does to the image folder:

```
node .claude/skills/project-page/helper/custom-images.ts <id> <anchor>
```

It prints JSON: `delete`, the section's images no other field in the Stub names, and `keep`, each of its images another field still names (`namedBy`, such as `page.surfaces[0].screenshot.image` or another Custom section's image). An image is named only by an `image:` field in `page:` or by `wordmark:`, the fields the build's `missing-image` rule reads; a file name in alt text, a caption or a URL doesn't name it. Don't grep the Stub for this. It needs a Stub the build accepts: when it says to run `npm run check:content`, fix that first or report it to the Owner.

Ask it before you take the section out, since it reads the section from the Stub. Then take the whole section out of `custom:`, changing nothing else, and delete each file in `delete` (`rm <file>`, so `git diff` shows it). Keep each one in `keep`. Removing more than one section, do them one at a time, asking the helper again for each: an image two removed sections share is kept for the first and deleted with the second.

Run `npm run check:content` and fix what it reports. Show the Owner:

- the diff: `git diff -- projects/<id>.yaml projects/<id>/`, which shows the section going and each image deleted;
- each image deleted, by file name;
- each image kept, by file name, with the field that still names it.

Ask: "Remove <heading> like this?" On a no, put the section back where it was, and the images (`git restore -- <file>` for each one deleted).

## 10. Next

When a change here makes another section stale, tell the Owner and offer to update it; change it only on their yes.

Then, when `screenshots` is named or missing, read `screenshots.md` and follow it. Otherwise read `sketch.md` and follow it: it knows when there's nothing for it to do, and goes on to the Wordmark and approval steps. In approval, name each image added or removed for a Custom section, and the Custom sections written, reordered or removed, by anchor.

# The Wordmark

You find the Project's Wordmark in its repo, or design one with the Owner, and put it in the image folder for the hero. RollCall's (`projects/rollcall/wordmark.svg`) is the worked example: its own logo, then its name, the neutral part in `currentColor` and the rest in its brand colours.

Run this step when `wordmark` is named, or is in the read step's `page.missing`. A Stub that already names a Wordmark keeps it unless `wordmark` is named.

Work in a scratch folder (`<scratch>` below). Candidates live there until one is chosen; only the chosen one goes in `projects/<id>/`.

## 1. Look in the repo

Search the clone for the Project's own branding:

```
find <clone> \( -name node_modules -o -name .git -o -name vendor -o -name dist -o -name build \) -prune -o -type f \( -iname '*logo*' -o -iname '*wordmark*' -o -iname '*brand*' -o -iname 'favicon*' -o -iname 'ic_launcher*' -o -iname 'apple-touch-icon*' -o -path '*AppIcon.appiconset/*' -o -path '*/branding/*' -o -path '*/assets/*icon*' \) -print
```

and read the README's header: an image in its first lines (`![…](…)` or `<img>`/`<picture>`) is usually its logo. Set aside UI icon sets and third-party logos; keep what stands for the Project itself.

- **Found one:** show it to the Owner (open the image, or render an SVG with `shoot`), and ask: "Use this as the Wordmark, base a Wordmark on it, or neither?"
  - *Use it:* only an SVG can be one, since the hero inlines it. Copy it to `<scratch>/wordmark.svg` and go to step 4. A raster logo can only be based on.
  - *Base on it:* go to step 2, with the logo as the mark and its colours as the palette.
  - *Neither:* ask the question below.
- **Found none:** ask "Do you want a Wordmark for <Name>? Without one, the hero shows the name as plain text." On a no, write nothing, and leave `wordmark` as missing.

## 2. Direction

Ask one at a time:

1. **Feel:** two or three words for it (sturdy, playful, technical, hand-made…), offering a few from the README's voice.
2. **Colours:** the repo's own colours (its logo, its app theme, its CSS), or the Owner's.
3. **Shape:** a mark plus the name, as RollCall's, or lettering alone.

## 3. Three candidates

Draw three SVGs, each a different answer to the direction, as `<scratch>/wordmark-a.svg`, `-b.svg`, `-c.svg`. Each one:

- has a `viewBox` that fits it closely: the hero draws it one line high, its width from that ratio;
- draws only with SVG shapes, `<text>` and attributes: no `<style>`, scripts, `on…` attributes, `<foreignObject>`, or links to anything but its own `#id`s (no outside fonts or images);
- draws lettering as paths, or as `<text>` in a font the page loads (Inter, JetBrains Mono, Caveat);
- colours its neutral parts with `currentColor` (or `light-dark(…)` in a `style` attribute, as RollCall's "call"), so they follow the theme; brand colours may be fixed;
- for a private repo, holds no link or comment naming it.

Check them against the build's Wordmark rules, and put each one that passes in the hero of the Project page:

```
node .claude/skills/project-page/helper/wordmark.ts <scratch>/wordmark-a.svg <scratch>/wordmark-b.svg <scratch>/wordmark-c.svg [--private-repo <owner/name>] --page <scratch>/out/projects/<id>/index.html
```

`--private-repo` when the read step said the repo is private. `--page` is the Project page as built from the draft: build it and serve it in the background as in `approve.md`'s steps 1 and 2, with its one preview server, and reuse that server through this step (pages the helper writes later are served too). The helper prints, for each candidate, its `errors` (what fails the build), its `warnings` (`wordmark-fixed-colours`: no colour follows the theme) and, when it has no errors, `page`: a copy of the built page beside it, `wordmark-a.html`, with the candidate in the hero. Fix every error and run it again; a candidate with errors is never shown.

Shoot each candidate's page:

```
node .claude/skills/project-page/helper/shoot.ts http://127.0.0.1:4330/projects/<id>/wordmark-a.html --out <scratch>/wordmarks --name wordmark-a --theme dark,light --width 1280,390
```

Look at every shot before the Owner does. A candidate is legible when each part of it stands out from the background in both themes and it still reads at 390 wide; the build only warns about a Wordmark that may vanish, so this check is yours. Redraw one that isn't, and check and shoot it again.

Send the Owner the three together, dark and light at 1280 side by side for each, labelled A, B and C, with a line on the idea behind each.

## 4. Revise until one is picked

The Owner picks one, asks for changes, or mixes them ("B's mark with C's lettering"). Each round draws the new candidates as new files (`wordmark-d.svg`, …), then checks, shoots and shows them as in step 3. Repeat until the Owner picks one. A Wordmark taken from the repo as it is (step 1) is checked and shot the same way, and the Owner confirms it.

## 5. Write it

Copy the chosen SVG to `projects/<id>/wordmark.svg`, with a comment at its top saying what it's drawn from, as RollCall's has (for a private repo, without naming the repo). Set the Stub's `page.wordmark: wordmark.svg`, after its `kicker`, as RollCall's Stub has it; on a run with names, show the diff first. A `.gitkeep` in the image folder can go.

Remove the candidates' pages from the build output (`<scratch>/out/projects/<id>/wordmark-*.html`).

## 6. Offer it to the repo

A Wordmark drawn here (not one taken from the repo as it is) is offered to the Project's repo through the Handoff, as its optional Wordmark section (`handoff-template.md`), for the README's header:

- **A Handoff delivered in this run as a file:** add the section to that file.
- **One filed as an issue in this run:** ask the Owner whether to add the section to it, and on a yes, write the body plus the section to `<scratch>/handoff.md` and try `gh api -X PATCH repos/<owner/name>/issues/<n> -F body=@<scratch>/handoff.md`. When it fails, tell the Owner why, write the section to `<scratch>/handoff-<id>-wordmark.md`, and give them that full path.
- **No Handoff in this run:** ask the Owner whether to send it as a Handoff of its own ("<Name>'s Wordmark"), delivered as `handoff.md`'s step 3 says.

Then go on to `approve.md`.

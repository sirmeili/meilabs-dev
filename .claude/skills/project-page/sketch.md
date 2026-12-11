# The Sketch

You trace the Project's screenshots into a Sketch: a hand-drawn SVG of its Surfaces, which opens the Project page and wipes away to the screenshots. RollCall's is the worked example: `projects/rollcall/sketch.svg`, and the `sketch:` in `projects/rollcall.yaml`. Draw it with the marks in `sketch-vocabulary.md` (in this folder), and read that file before you draw.

The Stub's `sketch:` holds the SVG's file name and 1 to 3 screenshots, each with its `box` on the Sketch's 1000 × 520 frame:

```yaml
  sketch:
    image: sketch.svg
    screenshots:
      - image: requests.png
        alt: RollCall web app, Requests page
        box: { x: 20, y: 40, w: 620, h: 414 }
      - image: reader.svg
        alt: RollCall badge reader, line drawing
        box: { x: 700, y: 120, w: 260, h: 300 }
        cutout: true
```

A screenshot is framed: a border and a grey fill, cropped to fill its box. `cutout: true` marks a Cut-out instead, an image with no background of its own, such as a line drawing or a render on transparency. It shows with no border and no background, so the page shows through it in both themes, and it's fitted inside its box rather than cropped. Screenshots draw in list order, so where boxes overlap, a later one draws over an earlier one: list a screenshot after the one it should sit on.

Work in a scratch folder (`<scratch>` below).

## 1. Know what to do

- **`sketch` named, or in the read step's `page.missing`:** draw it, from step 2.
- **No names, and the Stub has a Sketch:** keep it. Check only that it still draws the Surfaces: each Surface in the Sketch has a comment naming it as the Stub's Surface `name` does (`<!-- Web app: Requests -->`). For each Surface with a screenshot that the Sketch doesn't draw, tell the Owner: "The Sketch doesn't draw <Surface>. Redraw it with <Surface> in? (`sketch`)". On a yes, draw it from step 2; otherwise go to step 7.
- **A run with names but not `sketch`:** go to step 7.

## 2. Choose the screenshots

A Sketch is traced from screenshots, so it needs at least one: the images in `projects/<id>/` that show a Surface.

- **None:** there's no Sketch. Write no `sketch:`, tell the Owner it needs a screenshot first (`/project-page <id> screenshots` looks for them), and go to step 7.
- **One per Surface, at most three.** Propose, for each Surface, the image its card shows, or another of its screens that shows more (RollCall's Sketch shows the web app's Requests page; its card, the Shopping list). With more than three Surfaces, ask the Owner which three.

The Owner confirms the choice. A screen not in the folder yet is shot as in `screenshots.md`'s step 3, and stored as in its step 4.

## 3. Lay out the frame

Place each Surface's outer frame on the 1000 × 520 frame, as `sketch-vocabulary.md`'s "A Surface" says: the widest at the left, a phone over its right edge, hardware at the far right, overlapping, leaving room for two or three margin notes.

Frames may overlap. Order the screenshots so the one drawn in front comes later in the list, since a later screenshot draws over an earlier one.

Each frame has its screenshot's proportions. `file projects/<id>/<image>` gives its size; scale it to fit. RollCall's `requests.png` is 1680 × 1120 (1.50), drawn 620 × 414; `spools.png` 780 × 1690 (0.46), drawn 200 × 433. Each frame's `x`, `y`, `width` and `height` are that screenshot's `box`.

## 4. Trace

Look at each screenshot, then draw `<scratch>/sketch.svg` with `sketch-vocabulary.md`'s marks: the frame and its main group, one commented group per Surface traced from its screenshot, the labels, the margin notes with their arrows, and `fig. 2`. Start it with a comment saying what it draws, as RollCall's does. The margin notes come from what the Stub's Surface text says is worth a look; never invent a feature.

For a private repo (the read step's `private`), no comment, note or label names the repo.

## 5. Check and render it

Check it against the build's Sketch rules and its frame:

```
node .claude/skills/project-page/helper/sketch.ts <scratch>/sketch.svg [--private-repo <owner/name>]
```

It prints `errors`: `sketch-fixed-colour` (a colour that won't follow the theme, or a shape with no fill), `private-repo-leak`, and `sketch-frame` (not drawn on `viewBox="0 0 1000 520"`). Fix every one and run it again.

Then put it in the draft, uncommitted, so the page can render it. On a run with names, first copy the Stub and the old `sketch.svg` to `<scratch>/before/`, so a no puts them back. Copy the Sketch to `projects/<id>/sketch.svg`, and write the Stub's `sketch:` after its `links`, as RollCall's Stub has it: `image: sketch.svg`, then each chosen screenshot's `image`, its `alt` (which Surface and which screen, as `screenshots.md`'s step 5 says) and its `box`.

Then decide each screenshot's `cutout`. Suggest `cutout: true` for an SVG, or for a PNG that `file projects/<id>/<image>` reports as RGBA, and ask the Owner: "<image> looks like a Cut-out (no background of its own). Show it without a box? (`cutout: true`)". Never set it silently: an RGBA PNG can be fully opaque, and an SVG can draw its own background. Leave `cutout` out for a framed screenshot.

Build and serve the draft as in `approve.md`'s steps 1 and 2, with its one preview server.

Shoot the figure in both themes, at rest, fully sketched, and all screenshots:

```
node .claude/skills/project-page/helper/shoot.ts http://127.0.0.1:4330/projects/<id>/ --out <scratch>/sketch --name sketch-rest --theme dark,light --width 1280 --selector ".project-hero .sketch-figure"
node .claude/skills/project-page/helper/shoot.ts http://127.0.0.1:4330/projects/<id>/ --out <scratch>/sketch --name sketch-drawn --theme dark,light --width 1280 --selector ".project-hero .sketch-figure" --wipe 0
node .claude/skills/project-page/helper/shoot.ts http://127.0.0.1:4330/projects/<id>/ --out <scratch>/sketch --name sketch-shots --theme dark,light --width 1280 --selector ".project-hero .sketch-figure" --wipe 100
```

Look at every shot before the Owner does:

- every mark shows in both themes, and the frames' cards are the page's card colour, not white in dark;
- with `--wipe 100`, each screenshot sits where `--wipe 0` draws its Surface: same corners, same overlap;
- a Cut-out has no grey box behind it, in either theme, and overlapping screenshots draw in the order meant;
- nothing is cut off at the frame's edge, and no note crosses a mark;
- each Surface reads as its screenshot: its layout, its labels.

Redraw what fails, and check and shoot it again.

## 6. Show the Owner

Send together:

- the fully sketched shots, dark and light, side by side;
- beside them, the screenshots it's traced from, by file name (`projects/<id>/<image>`);
- the shots at rest, dark and light;
- the proposed changes: the `sketch:` diff (`git diff -- projects/<id>.yaml`), and the SVG's (`git diff -- projects/<id>/sketch.svg`, or the whole file for a new Sketch).

Ask: "Keep this Sketch, or what should change?" Redraw for each change as new files (`<scratch>/sketch-b.svg`, …), then check, render and show it again (steps 5 and 6), until the Owner says yes. Until then it's kept only as a proposal: nothing is committed, and a no puts it back, as below. The approval step commits the page.

On a no to the whole Sketch, put back what step 5 saved (or, for a new one, remove `projects/<id>/sketch.svg` and the `sketch:`), and leave `sketch` as missing.

## 7. Next

When `wordmark` is named or missing, read `wordmark.md` and follow it: it ends in the approval step. Otherwise read `approve.md` and follow it. In approval, name the Sketch among what this run drew.

# Screenshots

You give each Surface card a real screenshot: an image file in the image folder, `projects/<id>/`, and the Surface's `screenshot:` in the Stub naming it. Every image shows the Project as it really is: never invented data, never the Owner's real data, never a placeholder.

The `screenshots` section is the images only. It never rewords a card, and a run naming it changes no text in the Stub.

## 1. Know which Surfaces to shoot

- **No names:** each Surface in the Stub with no `screenshot:`, or whose image isn't in `projects/<id>/`.
- **`screenshots` named:** every Surface that has a `screenshot:`, and every image only the Sketch shows (a `page.sketch.screenshots` image no Surface uses, like RollCall's `requests.png`, its web app's Requests page). You retake each image and keep its file name; see step 5. An image only the Sketch shows comes from its Surface's source, at the screen it shows. A Surface with no `screenshot:` isn't touched: tell the Owner it has none, and that `/project-page <id>` looks for one.

The Surface's shape is the one in `src/projects/page.ts`. Today it's one `screenshot:` per Surface (`image`, `alt`, optional `frame` or `cutout`). When `page.ts` has a list of screenshots on a Surface instead, write that list form, one entry per image, and everything below applies to each entry.

## 2. Find each Surface's source

Try these in order, and take the first that shows the Surface:

1. **An image already in the repo.** Look in the clone for a preview PNG, docs screenshots (`docs/`, `screenshots/`, `assets/`, `.github/`), the README's images, store listings (`fastlane/metadata/`), and renders beside hardware files (`.scad`, `.stl`, `.step`). Use it as it is, when it's the Surface and it's current.
2. **The Project, run locally on its own seed or demo data.** Look for the repo's demo setup: a seed script, fixtures, a `demo` command or flag, a compose file with demo data, the README's quick start. Run it in scratch space, then shoot it (step 3).
3. **A design file, rendered.** A `.dc.html` design file (or another HTML design) of the Surface. Shoot it as a page, with `--selector` when the file holds several screens.
4. **The Owner.** Ask: "Where can I get a screenshot of <Surface>?" Use what they point at: a page to shoot (the model in the 3D mockup viewer, a demo they host), or a file they give you.

Demo data:

- Use only what the repo ships as seed or demo data. Never write data of your own to fill a screen.
- Never the Owner's real data: not their server, their database, their config or `.env` outside the clone, or a session signed in as them.
- When there's no demo setup, or the Project can't run in the session (it needs hardware, a phone, a secret, or a host the network blocks), ask the Owner before going on to 3 and 4: "<Surface> has no demo data I can run. Is there a seed I've missed, or should I use <the next source>?"

When no source is left and the Owner has none, the Surface has no screenshot: its card shows no image, and nothing stands in for it. "None" is an answer.

## 3. Shoot

Shoot one image per screenshot, in one theme: the Project's own default look (`--theme light` when it follows the device). The site shows the same image in dark and light, so there's never a dark/light pair. `--scale 2` keeps them sharp, as RollCall's are.

The width suits the Surface's kind:

- **A web app:** serve it on `127.0.0.1` and shoot the route that shows the Surface best, at desktop width.

  ```
  node .claude/skills/project-page/helper/shoot.ts http://127.0.0.1:<port>/<route> --out <scratch>/shots --name <file> --theme light --width 1280 --scale 2
  ```

- **A phone app:** its web build at phone width, `--width 390`. A native app that can't run here goes to the Owner (source 4).
- **A CLI:** run its main command on the demo data under `script`, so it prints as it does in a terminal, colours and all (on macOS, `script -q <scratch>/<file>.txt <command>`). Render that as a terminal window, and shoot just the window:

  ```
  script -q -c "<command>" <scratch>/<file>.txt
  node .claude/skills/project-page/helper/terminal.ts <scratch>/<file>.txt --out <scratch>/<file>.html --title "<command>"
  node .claude/skills/project-page/helper/shoot.ts file://<scratch>/<file>.html --out <scratch>/shots --name <file> --theme dark --width 1280 --scale 2 --selector .terminal
  ```

- **A design file:** `file://<clone>/<path>.dc.html`, at the width the design is drawn for, with `--selector` for one screen.

A screen behind a sign-in or a few clicks: sign in as the demo data's user, or ask the Owner for the route that reaches it.

`shoot` writes `<file>-<theme>-<width>.png`. Look at each one yourself before you keep it: it shows the Surface (not a loading spinner, an error or a sign-in page), nothing is cut off, and no real person's data is in it. Then move it into the image folder under its own name.

## 4. Name and store the images

- Each image goes in `projects/<id>/`, flat, named for what it shows, lower case: `shopping-list.png`, `spools.png`, `scanner-case.png`. The name matches `^[\w-][\w.-]*\.(png|jpe?g|webp|avif|gif|svg)$`; never `-dark` or `-light` in it.
- Copy a repo image as it is; the build resizes it.
- Remove the folder's `.gitkeep` once it holds an image.

## 5. Write the Stub

**A Surface getting its first screenshot** (a run with no names): add its `screenshot:` after its `body`, as RollCall's Surfaces have it:

```yaml
      screenshot:
        image: shopping-list.png
        alt: RollCall web app, Shopping list page
        frame: browser
```

- `alt` says which Surface and which screen, as RollCall's do. A design file's says it's a design; a render's says it's a render.
- `frame`: `browser` for a web app at desktop width, `phone` for a phone screen, none for a render, a photo or a terminal. Only the Owner knows whether a tall image is a phone screen or a photo of hardware: propose one, and ask when you can't tell.
- `cutout`: only on a screenshot with no `frame`. Such a screenshot has a border and a grey fill. `cutout: true` marks a Cut-out instead, an image with no background of its own, such as a line drawing or a render on transparency: it shows with no border and no background, so the card shows through it in both themes, fitted inside its space. For an SVG, or a PNG that `file projects/<id>/<image>` reports as RGBA, propose `cutout: true`, and ask. Never set it silently: an RGBA PNG can be fully opaque, and an SVG can draw its own background.
- Never write `cutout` and `frame` on one screenshot: a browser window or phone always has a screen behind the image, and the build fails with `invalid-page-block`, naming the field. When an image in a `frame` looks like a Cut-out, ask the Owner which they want.
- `model`: a Model view, for a screenshot of a physical model. For each Surface's screenshot that shows one, read `model-views.md` (in this folder) and follow it: it finds the model's manifest in the repo and writes `model:` only for one that's on `main`.

**A Surface with no source:** write no `screenshot:` at all.

**A `screenshots` run:** retake each image under the file name the Stub already gives it, at the size the old one had (`file projects/<id>/<image>` prints it; halve it for `--width` at `--scale 2`). Write nothing else into the Stub but a `model:` the Owner says yes to: otherwise `git diff -- projects/<id>.yaml` stays empty. When a retaken image no longer matches its `alt` (the screen changed), tell the Owner and offer to update the `alt`; change it only on their yes.

Then check it:

```
npm run check:content
```

A `missing-image` error is an image the Stub names that isn't in `projects/<id>/`: put it there, or take the name out.

A `model:` can bring a Model view's own messages (`unreadable-model`, `model-not-on-main`, `too-many-model-views`): `model-views.md`'s build messages say what to do.

## 6. Say what's gone stale

Each image the Sketch shows (`page.sketch.screenshots`) sits in a box drawn for it. Check every one of them, taken this run or not, and when an image's shape no longer fits its box, say so: compare the image's width ÷ height with the box's `w` ÷ `h`, and report any off by more than 2%. For example: "spools.png is now 780 × 1500 (0.52); its Sketch box is 200 × 433 (0.46)." Offer to update the Sketch (`sketch`), and change it only on the Owner's yes.

With no screenshots at all, there's no Sketch: tell the Owner when a run leaves none and the Stub has one.

## 7. Next

The Sketch is traced from the screenshots chosen here, so it comes after this step: read `sketch.md` and follow it. It goes on to the Wordmark and approval steps. In approval, show the Owner each new or retaken image beside the page shots, by file name.

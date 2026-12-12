# Approval

The Owner reviews the built page, not YAML. You build the draft, show it in dark, light and phone width with the Stub diff, revise until the Owner says yes, then commit and push. You open the PR only on their yes, and never merge.

Use a scratch folder (`<scratch>` below) for the build, so `dist/` is left alone.

## 1. Build

```
GITHUB_TOKEN=$(gh auth token) MEILABS_OUT_DIR=<scratch>/out MEILABS_CACHE_DIR=<scratch>/cache npm run build
```

A build error in the sections you wrote is yours to fix before the Owner sees anything; report any other error. A `wordmark-fixed-colours` warning is the Owner's call. For a `model-not-on-main` or `too-many-model-views` warning, see `model-views.md`'s build messages.

## 2. Shoot it

Serve the build in the background, with the same `MEILABS_OUT_DIR`:

```
MEILABS_OUT_DIR=<scratch>/out npx astro preview --host 127.0.0.1 --port 4330
```

One preview server at a time, on port 4330, serving `<scratch>/out`, in every step that uses one (this one, the Sketch's, the Wordmark's): when one is already running and nothing has been rebuilt since, reuse it; before a build into `<scratch>/out`, stop it, and start it again after the build.

Then shoot the Project page, whole, in both themes at desktop and phone width:

```
node .claude/skills/project-page/helper/shoot.ts http://127.0.0.1:4330/projects/<id>/ --out <scratch>/shots --name <id> --theme dark,light --width 1280,390 --full-page
```

It prints the PNGs it wrote, named `<id>-<theme>-<width>.png`. Look at each one yourself first: a section cut off, overflowing at 390 wide, or unreadable in one theme is yours to fix and reshoot.

## 3. Show the Owner

Send, together:

- the dark and light shots at 1280, and one shot at 390;
- the Stub diff: `git diff -- projects/<id>.yaml projects/<id>/`, which also lists each image deleted, or the whole file for a new Stub;
- the page parts still missing, each by its section name: `check.ts` lists them again (`sketch`, `wordmark`, and any the Owner skipped); and each Surface left without a screenshot, which `check.ts` doesn't count as missing;
- each screenshot taken or retaken this run, by file name;
- each image added or removed for a Custom section this run, by file name;
- a Sketch drawn this run: its fully sketched shots from the Sketch step, beside the screenshots it's traced from.

Ask: "Ship this as it is, or what should change?"

## 4. Revise

Make each change the Owner asks for, then build, shoot and show again (steps 1 to 3). Repeat until they say yes. Their yes covers what they last saw, nothing changed since.

## 5. Commit and push

On the Owner's yes, stop the preview server, then:

```
git add projects/<id>.yaml projects/<id>/
git commit -m "<Name>'s Project page: <the sections written>"
git push -u origin project-page/<id>
```

`<the sections written>` uses the section names from `SKILL.md`, and names each Custom section written by its anchor: "RollCall's Project page: tagline, custom-rendered-with-it". A reorder or a removal says so, with the anchors: "RollCall's Project page: reorder custom-why-it-exists, custom-rendered-with-it", "RollCall's Project page: remove custom-rendered-with-it".

## 6. The PR

Run the pre-PR checks `AGENTS.md` lists. Report each failure to the Owner, and fix it on their say.

Then ask: "Open a PR for `project-page/<id>`?" Open it only on their yes:

```
gh pr create --base main --head project-page/<id> --title "<Name>'s Project page" --body "<what's written, what's still missing>"
```

Give the Owner its link. Merging is theirs.

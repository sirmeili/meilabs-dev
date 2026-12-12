# Model views

A Model view is the live 3D model a Visitor can turn, shown in place of an image (`GLOSSARY.md`). The Stub makes one by adding `model:` to the image: a path, from the repo's root, to a 3D Mockup Viewer manifest in the Project's repo. The image stays as the poster, shown first.

The screenshots step (`screenshots.md`) and the Custom sections step (`custom.md`) send you here for each image they write or keep that shows a physical model: a render, a photo of the hardware, a shot of the model in 3D Mockup Viewer.

`model:` goes on exactly these images:

- a Surface's `screenshot:` with no `frame:` (the build rejects `model:` with `frame:`; with a `frame:`, ask the Owner whether to drop the frame or keep the still image);
- a `cards` item's image;
- the `prose` image.

The Sketch's screenshots and the Wordmark stay still images, and a `grid` has no images: none of them takes `model:`, and you never offer one there.

## 1. Find the model's manifest

Look in the clone beside the hardware files:

```
find <clone> \( -name node_modules -o -name .git \) -prune -o -type f \( -iname '*.scad' -o -iname '*.stl' -o -iname '*.3mf' -o -iname '*.glb' -o -iname '*.step' -o -iname '*manifest*.json' \) -print
```

A manifest is a JSON file with a `parts` list, each part an `id` with a `file` (an STL, 3MF or GLB), a `scad` (`{ "file", "defines" }`) or both, relative to the manifest's folder. Open each one you find, and match it to the image by its name and parts.

- **A manifest for the image's model:** check it's on `main`, since the build reads it from there:

  ```
  gh api "repos/<owner/name>/contents/<path>?ref=main" --silent
  ```

  When it is, ask: "<image> shows <model>. Show it as a Model view (the live model, with this image first)?" On a yes, add `model: <path>` to the image, after its `alt` (or `cutout`). When it isn't on `main` yet, treat it as missing (step 2), so the Stub never names a manifest the repo doesn't have.
- **No manifest, but the model's files are there:** ask: "<Name> has no 3D Mockup Viewer manifest for <model>. Draft one for its repo, so a later run can show it as a Model view?" On a yes, go to step 2. On a no, the image stays a still image.
- **No model files:** the image stays a still image.

A public Model view gets its own "Open in 3D ↗" link from the build, once its manifest is on `main`. When the Stub has a hand-written link to the same model in 3D Mockup Viewer (in `links:` or on the Surface), offer to take it out.

## 2. Draft the 3D Mockup Viewer manifest for a Handoff

The manifest goes to the repo through a Handoff, never into the Stub: until it's on `main`, the image keeps no `model:`.

Draft it from the repo's own files, one part per piece of the model, each with an `id`, a `name`, and the `file` or `scad` the repo already holds. The format is 3D Mockup Viewer's (`docs/manifest.md` in `sirmeili/3d-mockup-viewer`). Place it beside the files it names, such as `hardware/enclosure/manifest.json`. Write the run's drafts, one entry per model, to `<scratch>/manifests.json`:

```json
[{ "path": "hardware/enclosure/manifest.json", "manifest": { "name": "…", "parts": [ … ] } }]
```

Then pick where it goes:

- **A Handoff this run is still drafting** (`handoff.md`, not yet given to the Owner): one more item in it, numbered after its last section and before the Wordmark:

  ```
  node .claude/skills/project-page/helper/mockup-viewer-manifest.ts --name <Name> --repo <owner/name> --number <n> --clone <clone> <scratch>/manifests.json
  ```

  It prints `section`, to put in the Handoff as section `<n>`, and `acceptance`, the items to add before "Merged on".
- **Otherwise** (the Handoff was already given, an earlier run gave it, or there's none): a second Handoff holding only the manifests:

  ```
  node .claude/skills/project-page/helper/mockup-viewer-manifest.ts --name <Name> --repo <owner/name> --alone --clone <clone> <scratch>/manifests.json
  ```

  It prints its `title` and `body`. Write the body to `<scratch>/handoff-<id>-manifest.md` and deliver it as `handoff.md`'s step 3 says. A later step in this run that drafts another manifest adds it to `manifests.json`, runs this again, and updates what was delivered: the file, or the issue (`gh api -X PATCH repos/<owner/name>/issues/<n> -F body=@<scratch>/handoff-<id>-manifest.md`).

The 3D Mockup Viewer manifest helper refuses a manifest whose parts the clone doesn't hold, with a path that's absolute, a URL or outside the repo, or with no parts or a repeated `id`, and says why: fix the draft. Show the Owner the section or the second Handoff, and revise until they say it's right.

Tell the Owner the image keeps its still image for now, and that once the manifest is on `main`, `/project-page <id> screenshots` (for a Surface) or `/project-page <id> custom-<anchor>` (for a Custom section) offers the Model view.

## Build messages

`npm run check:content` and the build can report these for a Model view:

- `invalid-page-block` (error): `model:` on an image that can't take one (a framed Surface screenshot, the Sketch, a grid row), or a path that isn't a repo-relative `.json` path. Fix the Stub.
- `unreadable-model` (error, private repo only): the build can't copy the manifest or a file it names from the repo's `main` (missing, not JSON, no `parts`, or a path outside the repo). Fix it in the repo through a Handoff (step 2), or take `model:` out until it's fixed.
- `model-not-on-main` (warning, public repo): the manifest isn't on the repo's `main`, so the page shows the still image, with no "Open in 3D ↗". Treat it as a missing manifest (step 2), or take `model:` out.
- `too-many-model-views` (warning): more than 8 Model views on one page. Tell the Owner, and offer to keep only the ones that matter most.

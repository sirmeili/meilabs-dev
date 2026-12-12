# Model views load a vendored viewer, and public models live in their own repo

A Model view shows a Project's 3D model in 3D Mockup Viewer's compact embed (its viewer page with `?embed`, the model alone), put on the page with `embedViewer()` from the viewer's `embed.mjs`. We vendor a pinned release of the viewer (`embed.mjs` and the OpenSCAD edition's viewer page, which also renders parts given only as OpenSCAD source) into meilabs.dev rather than load it from the viewer's GitHub Pages site, so a new viewer release can't change or break Project pages: upgrading is a deliberate bump. The model itself stays in the Project's repo. The Stub's `model:` field is always a path to a manifest there. For a public repo, the Visitor's browser fetches it from `main`, so a change to the model shows on the page with no Handoff. For a private repo, the build copies the manifest and its part files into the site's output, since a Visitor can't reach a private repo and the site never links into one.

## Considered Options

- **Load the viewer at runtime from the viewer's site**: always current, but any viewer release changes every Project page untested.
- **The viewer's `<mockup-embed>` element** (in the same `embed.mjs`): it unloads a view that scrolls far away, and shows its own "Show 3D view", loading and error text. A Model view is never unloaded and, on failure, leaves its poster with no message, which `embedViewer()`'s promise and events give directly.
- **Copy every model into `projects/<id>/`**, as screenshots are: what's shown is what was approved, but a public model would lag its repo until someone re-copied it.
- **Two Stub fields, one for a repo path and one for a copied file**: explicit, but the Owner would have to track each repo's visibility and copy private models by hand.

## Consequences

- A public model can break between builds when its repo moves or changes a file. The build warns rather than fails when the manifest isn't on `main`, and at runtime a model that fails to load leaves its poster screenshot in place.
- A private model is only as current as the last build.
- The "Open in 3D" link to the full viewer is derived only for public models, since the hosted viewer can't reach a private one.

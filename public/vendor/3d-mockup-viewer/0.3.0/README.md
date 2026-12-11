# 3D Mockup Viewer 0.3.0, vendored

The pinned release Model views load (ADR 0002). Served from the site at
`/vendor/3d-mockup-viewer/0.3.0/`; `src/projects/model-views.ts` (`MOCKUP_VIEWER`) names this folder.

- Release: https://github.com/sirmeili/3d-mockup-viewer/releases/tag/v0.3.0
- Asset: `mockup-viewer-dist.zip`, sha256 `4d45edf3a5b458687188697f4c2b7d55397e702055e6af87a50d3cb0281b2bf6`

Taken from the zip as released, unchanged: `embed.mjs` (`embedViewer()`), and the OpenSCAD edition's
`openscad/viewer.html`, `openscad/scad-worker.js`, `openscad/openscad.js` (GPL-2.0-or-later, see
`openscad/OPENSCAD-COPYING.txt`) and `openscad/fonts/` (SIL OFL 1.1, see `openscad/fonts/OFL.txt`).
`LICENSE` and `THIRD_PARTY.md` come from the repo at the `v0.3.0` tag. The viewer page still loads three.js r128,
fflate 0.6.9 and Google Fonts from their CDNs, as released.

To bump: unpack the new release's zip into a new `public/vendor/3d-mockup-viewer/<version>/` with the same files,
update `MOCKUP_VIEWER` in `src/projects/model-views.ts`, delete the old folder, and check the Model views in a browser.

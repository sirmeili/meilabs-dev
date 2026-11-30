# meilabs.dev

Source for meilabs.dev: my lab notebook of projects, prototypes, learning and skills.
An Astro + TypeScript static site, served by a static Cloudflare Worker.

## Setup

```sh
npm install
npx wrangler login   # only needed to deploy
```

## Develop

```sh
npm run dev          # Astro dev server
npm run build        # real build into dist/ (reads GitHub; see below)
npm run preview      # build, then serve dist/ the way Cloudflare does (http://localhost:8787)
```

The real build reads GitHub through the GitHub source (`src/github/`). Give it tokens
through the environment:

- `GITHUB_TOKEN`: reads this repo's issues and public repos. Locally: `GITHUB_TOKEN=$(gh auth token) npm run build`.
- `MEILABS_PRIVATE_TOKEN`: a fine-grained, read-only token for the private repos the site shows.

Other settings (see `src/config.ts`): `MEILABS_CONTENT_ROOT`, `MEILABS_GITHUB_SOURCE`
(`live` or `fixture`), `MEILABS_GITHUB_FIXTURES`, `MEILABS_OUT_DIR`.

## Test

```sh
npm test               # fixture-build tests (vitest), no secrets needed
npm run build:fixture  # build the `site` fixture into .fixture-builds/site
npm run test:browser   # Playwright against the built fixture site (needs Chromium)
npm run typecheck
```

Fixture cases live in `tests/fixtures/<case>/`, each with a `content/` root and a
`github/` folder that the fixture GitHub source serves. The pull-request check in
`.github/workflows/site.yml` runs all of these with no secrets.

## Deploy

```sh
npm run deploy
```

Builds the site and deploys `dist/` to the Worker named `meilabs`, which serves
`meilabs.dev` (see `routes` in `wrangler.jsonc`). An unknown URL gets the site's
404 page.

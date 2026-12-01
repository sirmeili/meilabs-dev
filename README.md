# meilabs.dev

Source for meilabs.dev: my lab notebook of projects, prototypes, learning and skills.
An Astro + TypeScript static site, served by a static Cloudflare Worker.

## Setup

```sh
npm install
npx wrangler login   # only needed to deploy by hand
```

## Develop

```sh
npm run dev          # Astro dev server
npm run build        # real build into dist/ (reads GitHub; see below)
npm run preview      # build, then serve dist/ the way Cloudflare does (http://localhost:8787)
```

### Running the real build locally

The real build reads GitHub through the GitHub source (`src/github/`): this repo's
issues, the repos the site shows, and their commits. Page dates come from git, so
build from a full clone, not a shallow one. Give it tokens through the environment:

- `GITHUB_TOKEN`: reads this repo's issues and public repos. Locally, use your own
  `gh` login:

  ```sh
  GITHUB_TOKEN=$(gh auth token) npm run build
  GITHUB_TOKEN=$(gh auth token) npm run preview   # build and serve it as it will deploy
  ```

- `MEILABS_PRIVATE_TOKEN`: a fine-grained, read-only token for the private repos the
  site shows. Your `gh` token can usually read those too, so locally it's optional.

Other settings (see `src/config.ts`): `MEILABS_CONTENT_ROOT`, `MEILABS_GITHUB_SOURCE`
(`live` or `fixture`), `MEILABS_GITHUB_FIXTURES`, `MEILABS_OUT_DIR`.

The build fails loudly on broken content and private-repo leaks: errors are printed as
`[meilabs] error <rule>: <message>` and stop the build; warnings are printed and don't.

### Checking content without building

```sh
npm run check:content
```

The content check loads every content collection and runs the build rules, the same
code the build runs, but renders no pages. It uses the live GitHub source with your
`gh` login's token (or `GITHUB_TOKEN`, if set), and needs no other secrets. It prints
each finding in the build's `[meilabs]` form and exits non-zero on any error; a file a
collection's schema rejects is reported as `content-collection`. `/journal` runs it
before committing each run on its batch, and again before `/journal pr` opens the
batch's PR. It reads the same settings as the build, so
`MEILABS_CONTENT_ROOT` and the fixture settings work with it too.

Like the build, it reads Entries, Courses and Learning from the working tree, but this
repo's `meilabs.yaml` and `.claude/skills/` through GitHub, from the default branch. So
a Skill or `meilabs.yaml` change on a branch (and an Entry citing that new Skill) only
passes the check once it's merged to `main`.

## Test

```sh
npm test               # fixture-build tests (vitest), no secrets needed
npm run build:fixture  # build the `site` fixture into .fixture-builds/site
npm run test:browser   # Playwright against the built fixture site (needs Chromium)
npm run typecheck
```

Fixture cases live in `tests/fixtures/<case>/`, each with a `content/` root and a
`github/` folder that the fixture GitHub source serves.

## Deploy

`.github/workflows/site.yml` holds two jobs:

- **Tests and fixture build** (`check`) runs on pull requests (and manual runs): the
  type check, `npm test`, the fixture build and the browser tests, with no secrets, so
  fork PRs can run it. It's the status check the `main` ruleset requires.
- **Build and deploy** (`deploy`) runs on every push to `main`, nightly at 09:23 UTC, on
  issue changes (opened, edited, closed, reopened, labeled, unlabeled, deleted) and on
  manual runs (Actions > Site > Run workflow). It checks out full history, runs
  `npm run build` against live GitHub, then `npx wrangler deploy`. If the build fails,
  the deploy step never runs, so the last good site stays live. Deploys share one
  concurrency group that queues runs and never cancels one in progress.

`wrangler deploy` publishes `dist/` to the Worker named `meilabs`, which serves
`meilabs.dev` (see `routes` in `wrangler.jsonc`). An unknown URL gets the site's 404
page. Cloudflare's own Workers Builds git auto-build is disconnected, so a push deploys
once, from the workflow.

### Secrets

Repo secrets (Settings > Secrets and variables > Actions) used by the deploy job:

| Secret | What it is |
| --- | --- |
| `MEILABS_PRIVATE_TOKEN` | Fine-grained GitHub token, read-only (Contents and Metadata: read), for the private repos the site shows. |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token that can edit Workers (the "Edit Cloudflare Workers" template). |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account that owns the `meilabs` Worker. |

`GITHUB_TOKEN` is the workflow's own token (`contents: read`, `issues: read`); it needs
no setup.

### Deploying by hand

```sh
npx wrangler login
GITHUB_TOKEN=$(gh auth token) npm run deploy
```

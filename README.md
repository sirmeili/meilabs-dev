# meilabs.dev

Placeholder landing page for meilabs.dev, served as a static Cloudflare Worker.

The whole site is `public/index.html`. Edit that file and redeploy.

## First-time setup

```powershell
npm install
npx wrangler login
```

## Preview locally

```powershell
npm run dev
```

Opens at http://localhost:8787.

## Deploy

```powershell
npm run deploy
```

The first deploy creates a Worker named `meilabs` and attaches `meilabs.dev` to it
(see `routes` in `wrangler.jsonc`). Cloudflare creates the DNS record and certificate.
If the domain already has an A/AAAA/CNAME record for the root, delete it in the
Cloudflare DNS tab first or the custom domain step will fail.

## Adding projects later

Give each project its own Worker and custom domain, e.g. `todo.meilabs.dev`,
by adding a route like `{ "pattern": "todo.meilabs.dev", "custom_domain": true }`
to that project's own `wrangler.jsonc`.

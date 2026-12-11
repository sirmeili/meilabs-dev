// Model views (src/components/project-page/ModelView.astro): each one swaps
// its poster for the live model the first time it comes into view, and keeps
// it from then on (it's never unloaded).
//
// The live model is the vendored 3D Mockup Viewer's compact embed (its viewer
// page with ?embed&controls=none: the model alone, no controls), put in an
// iframe by embedViewer() from the vendored embed.mjs, which this imports from
// the site only when a view first comes near. The iframe sits over the
// poster, hidden, until the viewer says the model loaded; then the poster is
// hidden (it keeps its place, so the view keeps the poster's size). If the
// viewer fails, times out or loads no model, the iframe goes and the poster
// stays, with no message. On a touch device the live model is held until
// it's tapped, so it doesn't trap the page's scrolling (model-view-touch.ts).

import { holdForTouch } from './model-view-touch.ts';

/** What this script uses of the vendored embed.mjs. */
interface EmbeddedViewer {
  iframe: HTMLIFrameElement;
  ready: Promise<{ model: unknown }>;
  on(type: 'error', fn: (e: { code: string; message: string }) => void): void;
  destroy(): void;
}
interface EmbedModule {
  embedViewer(el: Element, opts: { src: string; height?: string; title?: string; timeout?: number }): EmbeddedViewer;
}

/** How long a model may take to load before the poster is kept: the viewer may render a part from OpenSCAD source. */
const LOAD_TIMEOUT_MS = 60_000;

/** Start loading a little before the view scrolls in. */
const NEAR = '200px 0px';

/** The site's theme: the picker's choice, else the system's. */
function theme(): 'light' | 'dark' {
  const chosen = document.documentElement.getAttribute('data-theme');
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** The viewer page's URL in compact mode, showing the manifest. */
function viewerUrl(view: HTMLElement): string {
  const url = new URL(view.dataset.viewer!, location.href);
  url.searchParams.set('embed', '');
  url.searchParams.set('controls', 'none');
  url.searchParams.set('theme', theme());
  url.searchParams.set('manifest', new URL(view.dataset.src!, location.href).href);
  return url.href;
}

async function goLive(view: HTMLElement): Promise<void> {
  const stage = view.querySelector('.model-stage');
  if (!stage) return;
  view.dataset.state = 'loading';
  const live = document.createElement('div');
  live.className = 'model-live';
  stage.append(live);
  holdForTouch(view, stage);
  let viewer: EmbeddedViewer | undefined;
  const fail = () => {
    if (view.dataset.state !== 'loading') return;
    viewer?.destroy();
    live.remove();
    view.dataset.state = 'failed';
  };
  try {
    const { embedViewer } = (await import(/* @vite-ignore */ view.dataset.embed!)) as EmbedModule;
    viewer = embedViewer(live, { src: viewerUrl(view), height: '100%', title: view.dataset.title, timeout: LOAD_TIMEOUT_MS });
    viewer.on('error', fail);
    const info = await viewer.ready;
    if (!info.model) return fail();
    if (view.dataset.state === 'loading') view.dataset.state = 'live';
  } catch {
    fail();
  }
}

export function startModelViews(): void {
  const views = document.querySelectorAll<HTMLElement>('[data-model-view]:not([data-state])');
  if (views.length === 0) return;
  const near = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        near.unobserve(entry.target);
        void goLive(entry.target as HTMLElement);
      }
    },
    { rootMargin: NEAR },
  );
  for (const view of views) {
    view.dataset.state = 'poster';
    near.observe(view);
  }
}

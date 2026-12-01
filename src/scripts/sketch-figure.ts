// The Sketch figure's motion (src/components/project-page/Sketch.astro): the
// strokes draw in over about 1.7s, then from 2.1s to 4.0s the wipe sweeps to
// the screenshots and rests at about two thirds. The slider drags the wipe;
// Replay runs it all again. With reduced motion the figure stays at its
// resting state, which is how the page is built.

const DRAW_MS = 1700;
const WIPE_START_MS = 2100;
const WIPE_END_MS = 4000;
const SHAPES = 'path, line, polyline, polygon, rect, circle, ellipse';

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function setUp(figure: HTMLElement): void {
  const slider = figure.querySelector<HTMLInputElement>('.sketch-slider');
  const replay = figure.querySelector<HTMLButtonElement>('.sketch-replay');
  const ink = figure.querySelector<SVGSVGElement>('.sketch-ink svg');
  if (!slider || !replay || !ink) return;
  const rest = Number(figure.dataset.rest ?? 66);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;

  const setWipe = (percent: number) => {
    figure.style.setProperty('--wipe', `${percent}%`);
    slider.value = String(Math.round(percent));
  };

  // Each stroke draws in along its own length. Strokes the Sketch dashes
  // itself keep their dashes and fade in instead.
  for (const shape of ink.querySelectorAll<SVGGeometryElement>(SHAPES)) {
    if (getComputedStyle(shape).strokeDasharray !== 'none') {
      shape.classList.add('sketch-fade');
      continue;
    }
    const length = shape.getTotalLength?.();
    if (!length) continue;
    shape.style.setProperty('--len', `${Math.ceil(length) + 1}`);
    shape.classList.add('sketch-draw');
  }

  const stop = () => cancelAnimationFrame(frame);

  const play = () => {
    stop();
    if (reduceMotion.matches) {
      setWipe(rest);
      return;
    }
    figure.classList.remove('is-drawing');
    void figure.offsetWidth; // restart the draw-in
    figure.classList.add('is-drawing');
    setWipe(0);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start - WIPE_START_MS) / (WIPE_END_MS - WIPE_START_MS)));
      setWipe(rest * easeInOut(t));
      if (now - start < WIPE_END_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  slider.addEventListener('input', () => {
    stop();
    setWipe(Number(slider.value));
  });
  replay.addEventListener('click', play);
  figure.style.setProperty('--draw-ms', `${DRAW_MS}ms`);
  play();
}

export function startSketchFigures(): void {
  document.querySelectorAll<HTMLElement>('[data-sketch]').forEach(setUp);
}

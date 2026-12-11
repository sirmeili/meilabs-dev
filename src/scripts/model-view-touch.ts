// Turning a Model view by touch (#124). The live model's viewer takes every
// touch on it (its stage turns the model on a one-finger drag), so on a phone
// it would trap the page's scrolling. So, where the main pointer is a finger,
// a Model view is "held" until the Visitor taps it: the live model ignores
// pointers (data-touch="held" in project-page.css) and a see-through button
// over it, with a small "tap to turn" cue, takes the touches instead, which
// scroll the page as they would over any element. A tap on it lets the model
// turn (data-touch="turning"); a tap anywhere outside the view holds it again.
// With a mouse nothing is held: dragging turns the model straight away.

/** Whether the main pointer is a finger (a phone or tablet), not a mouse. */
const touchFirst = () => window.matchMedia('(pointer: coarse)').matches;

/** Holds a Model view's live model until it's tapped, on a touch device. */
export function holdForTouch(view: HTMLElement, stage: Element): void {
  if (!touchFirst()) return;
  const cue = document.createElement('button');
  cue.type = 'button';
  cue.className = 'model-touch';
  cue.innerHTML = '<span class="model-touch-cue mono">tap to turn</span>';
  stage.append(cue);
  view.dataset.touch = 'held';
  cue.addEventListener('click', () => {
    view.dataset.touch = 'turning';
  });
  document.addEventListener('pointerdown', (event) => {
    if (view.dataset.touch === 'turning' && !view.contains(event.target as Node)) view.dataset.touch = 'held';
  });
}

// Site menu: the flask button in the masthead slides the full site index in
// from the left. Clicking a link in it closes it.
import { createModal } from './modal.ts';

export function setUpSiteMenu(): void {
  const toggle = document.getElementById('navToggle');
  const panel = document.getElementById('navPanel');
  const backdrop = document.getElementById('navBackdrop');
  const closeButton = document.getElementById('navClose');
  if (!toggle || !panel || !backdrop || !closeButton) return;

  const menu = createModal({
    panel,
    backdrop,
    closeButton,
    onToggle: (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close site menu' : 'Open site menu');
    },
  });

  toggle.addEventListener('click', () => (menu.isOpen() ? menu.close() : menu.open(toggle)));
  panel.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) menu.close();
  });
}

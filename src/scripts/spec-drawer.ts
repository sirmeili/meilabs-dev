// Spec drawer: opens from any [data-drawer-open] button with the content of
// <template id="drawer-spec-<key>">. Focus handling is the shared modal's.
import { createModal } from './modal.ts';

export function setUpSpecDrawer(): void {
  const panel = document.getElementById('drawerPanel');
  const backdrop = document.getElementById('drawerBackdrop');
  const closeButton = document.getElementById('drawerClose');
  const body = document.getElementById('drawerBody');
  const index = document.getElementById('drawerIndex');
  if (!panel || !backdrop || !closeButton || !body || !index) return;

  const drawer = createModal({ panel, backdrop, closeButton });

  function openDrawer(key: string, opener: HTMLElement) {
    const template = document.getElementById(`drawer-spec-${key}`);
    if (!(template instanceof HTMLTemplateElement)) return;
    const content = template.content.cloneNode(true) as DocumentFragment;
    // The index sits in the drawer head, next to the close button.
    const specIndex = content.querySelector('.drawer-index');
    index!.textContent = specIndex?.textContent ?? '';
    specIndex?.remove();
    body!.replaceChildren(content);
    drawer.open(opener);
  }

  document.querySelectorAll<HTMLElement>('[data-drawer-open]').forEach((btn) => {
    btn.addEventListener('click', () => openDrawer(btn.dataset.drawerOpen!, btn));
  });

  // Following a link out of the drawer closes it first.
  panel.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) drawer.close();
  });
}

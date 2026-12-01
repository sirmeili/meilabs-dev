// A slide-over panel that takes over the page while open: the rest of the
// page goes inert, Tab stays inside the panel, Escape / the backdrop / the
// close button close it, and focus returns to whatever opened it.
// Used by the spec drawer and the site menu.

export interface ModalParts {
  panel: HTMLElement;
  backdrop: HTMLElement;
  closeButton: HTMLElement;
  /** Called after the panel opens or closes. */
  onToggle?: (open: boolean) => void;
}

export interface Modal {
  open(opener: HTMLElement | null): void;
  close(): void;
  isOpen(): boolean;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

function pageChrome(): Element[] {
  return [
    document.querySelector('.masthead'),
    document.getElementById('main'),
    document.querySelector('.site-footer'),
  ].filter((el): el is Element => el !== null);
}

export function createModal({ panel, backdrop, closeButton, onToggle }: ModalParts): Modal {
  let opener: HTMLElement | null = null;
  const isOpen = () => panel.classList.contains('open');

  function open(from: HTMLElement | null) {
    opener = from;
    backdrop.classList.add('open');
    panel.classList.add('open');
    pageChrome().forEach((el) => el.setAttribute('inert', ''));
    closeButton.focus();
    onToggle?.(true);
  }

  function close() {
    if (!isOpen()) return;
    backdrop.classList.remove('open');
    panel.classList.remove('open');
    pageChrome().forEach((el) => el.removeAttribute('inert'));
    onToggle?.(false);
    if (opener && document.contains(opener)) opener.focus();
  }

  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const focusables = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  backdrop.addEventListener('click', close);
  closeButton.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) close();
  });

  return { open, close, isOpen };
}

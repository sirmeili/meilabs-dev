// Spec drawer: opens from any [data-drawer-open] button, traps focus while
// open, closes on Escape, the backdrop or its close button, and returns focus.
export interface DrawerSpec {
  index: string;
  title: string;
  summary: string;
  rows: [string, string][];
}

export function setUpSpecDrawer(): void {
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const drawerPanel = document.getElementById('drawerPanel');
  const drawerClose = document.getElementById('drawerClose');
  const data = document.getElementById('drawerSpecData');
  if (!drawerBackdrop || !drawerPanel || !drawerClose || !data) return;
  const specs: Record<string, DrawerSpec> = JSON.parse(data.textContent || '{}');
  const pageChrome = [
    document.querySelector('.masthead'),
    document.getElementById('main'),
    document.querySelector('.site-footer'),
  ].filter((el): el is Element => el !== null);
  let lastOpener: HTMLElement | null = null;

  function renderSpecs(rows: [string, string][]) {
    const box = document.getElementById('drawerSpecs')!;
    box.replaceChildren(...rows.map(([k, v]) => {
      const row = document.createElement('div');
      row.className = 'spec-row';
      const key = document.createElement('span');
      key.className = 'spec-key mono';
      key.textContent = k;
      const val = document.createElement('span');
      val.className = 'spec-val mono';
      val.textContent = v;
      row.append(key, val);
      return row;
    }));
  }

  function openDrawer(key: string, opener: HTMLElement) {
    const spec = specs[key];
    if (!spec) return;
    lastOpener = opener;
    document.getElementById('drawerIndex')!.textContent = spec.index;
    document.getElementById('drawerTitle')!.textContent = spec.title;
    document.getElementById('drawerSummary')!.textContent = spec.summary;
    renderSpecs(spec.rows);
    drawerBackdrop!.classList.add('open');
    drawerPanel!.classList.add('open');
    pageChrome.forEach((el) => el.setAttribute('inert', ''));
    drawerClose!.focus();
  }

  function closeDrawer() {
    if (!drawerPanel!.classList.contains('open')) return;
    drawerBackdrop!.classList.remove('open');
    drawerPanel!.classList.remove('open');
    pageChrome.forEach((el) => el.removeAttribute('inert'));
    lastOpener?.focus();
  }

  document.querySelectorAll<HTMLElement>('[data-drawer-open]').forEach((btn) => {
    btn.addEventListener('click', () => openDrawer(btn.dataset.drawerOpen!, btn));
  });

  // Keep Tab inside the open drawer
  drawerPanel.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const focusables = [...drawerPanel.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])')];
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  drawerBackdrop.addEventListener('click', closeDrawer);
  drawerClose.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDrawer();
  });
}

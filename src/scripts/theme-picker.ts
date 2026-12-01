// Theme: System (default) / Light / Dark.
type Mode = 'system' | 'light' | 'dark';

export function setUpThemePicker(): void {
  const root = document.documentElement;
  const themeToggle = document.getElementById('themeToggle') as HTMLButtonElement | null;
  const themeMenu = document.getElementById('themeMenu');
  if (!themeToggle || !themeMenu) return;
  const themeOptions = [...themeMenu.querySelectorAll<HTMLButtonElement>('.theme-option')];

  function currentMode(): Mode {
    const t = root.getAttribute('data-theme');
    return t === 'light' || t === 'dark' ? t : 'system';
  }

  function applyMode(mode: Mode) {
    if (mode === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', mode);
    try {
      if (mode === 'system') localStorage.removeItem('meilabs-theme');
      else localStorage.setItem('meilabs-theme', mode);
    } catch {}
    syncThemeUI();
  }

  function syncThemeUI() {
    const mode = currentMode();
    themeToggle!.dataset.mode = mode;
    themeToggle!.setAttribute('aria-label', 'Colour theme: ' + mode);
    themeOptions.forEach((o) => o.setAttribute('aria-checked', String(o.dataset.mode === mode)));
  }

  function openThemeMenu() {
    themeMenu!.hidden = false;
    themeToggle!.setAttribute('aria-expanded', 'true');
    (themeOptions.find((o) => o.getAttribute('aria-checked') === 'true') || themeOptions[0]).focus();
  }

  function closeThemeMenu(returnFocus: boolean) {
    if (themeMenu!.hidden) return;
    themeMenu!.hidden = true;
    themeToggle!.setAttribute('aria-expanded', 'false');
    if (returnFocus) themeToggle!.focus();
  }

  themeToggle.addEventListener('click', () => {
    themeMenu.hidden ? openThemeMenu() : closeThemeMenu(false);
  });

  themeOptions.forEach((o, i) => {
    o.addEventListener('click', () => {
      applyMode(o.dataset.mode as Mode);
      closeThemeMenu(true);
    });
    o.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); themeOptions[(i + 1) % themeOptions.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); themeOptions[(i - 1 + themeOptions.length) % themeOptions.length].focus(); }
      if (e.key === 'Escape') { e.preventDefault(); closeThemeMenu(true); }
      if (e.key === 'Tab') closeThemeMenu(false);
    });
  });

  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('.theme-picker')) closeThemeMenu(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeThemeMenu(true);
  });

  syncThemeUI();
}

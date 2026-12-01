// The Lesson picker: choosing a page loads it into its viewer's iframe and
// updates the bar. Without script the picker's links still target the iframe.

export function setUpLessonPickers(): void {
  for (const viewer of document.querySelectorAll<HTMLElement>('[data-lesson-viewer]')) {
    const frame = viewer.querySelector('iframe');
    const meta = viewer.querySelector('.lesson-meta');
    const open = viewer.querySelector<HTMLAnchorElement>('.lesson-open');
    viewer.querySelector('.lesson-pick')?.addEventListener('click', (event) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
      if (!link || !frame) return;
      event.preventDefault();
      frame.src = link.getAttribute('href') ?? '';
      if (meta) meta.textContent = link.dataset.meta ?? link.textContent;
      if (open) open.href = link.href;
      for (const a of viewer.querySelectorAll('.lesson-pick a')) {
        a.classList.toggle('on', a === link);
        if (a === link) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
    });
  }
}

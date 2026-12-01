// The timeline's filter chips: by kind and by what an Entry is about. Rows
// carry data-kind="<kind>" and data-about="<type> <type>…"; a month with no
// matching rows is hidden, and "No Entries match." shows when nothing does.

export function setUpEntryFilter(): void {
  const filters = document.getElementById('entry-filters');
  if (!filters) return;
  const chosen: Record<string, string> = { kind: 'all', about: 'all' };

  const apply = () => {
    let shown = 0;
    for (const month of document.querySelectorAll<HTMLElement>('.timeline-month')) {
      let inMonth = 0;
      for (const row of month.querySelectorAll<HTMLElement>('.row')) {
        const kindOk = chosen.kind === 'all' || row.dataset.kind === chosen.kind;
        const aboutOk = chosen.about === 'all' || (row.dataset.about ?? '').split(' ').includes(chosen.about);
        row.hidden = !(kindOk && aboutOk);
        if (!row.hidden) inMonth++;
      }
      month.hidden = inMonth === 0;
      shown += inMonth;
    }
    const none = document.getElementById('no-match');
    if (none) none.hidden = shown > 0;
  };

  filters.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-value]');
    const group = button?.closest<HTMLElement>('[data-filter]');
    if (!button || !group?.dataset.filter) return;
    chosen[group.dataset.filter] = button.dataset.value ?? 'all';
    for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button));
    apply();
  });
}

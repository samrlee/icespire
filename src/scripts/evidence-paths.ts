export function setupEvidencePaths(root: HTMLElement) {
  const controls = root.querySelector<HTMLElement>('[role="group"]')!;
  const buttons = [...controls.querySelectorAll('button')];
  const reports = [...root.querySelectorAll('figure')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;

  function trace() {
    const report = reports[current];
    if (report.querySelector<HTMLButtonElement>('.trace')!.hidden) return;
    report.classList.remove('tracing');
    // Restart the short CSS sequence even if the last trace is mid-flight.
    report.getBoundingClientRect();
    report.classList.add('tracing');
  }
  function select(index: number) {
    current = index;
    reports.forEach((report, i) => {
      report.classList.remove('tracing');
      report.hidden = i !== current;
      buttons[i].setAttribute('aria-pressed', String(i === current));
    });
  }
  function updateMotion() {
    const level = document.documentElement.dataset.motion;
    const instant = motion.matches || level === 'off' || level === 'subtle';
    for (const report of reports) {
      report.classList.remove('tracing');
      const replay = report.querySelector<HTMLButtonElement>('.trace')!;
      if (instant && replay === document.activeElement) report.querySelector('a')!.focus({ preventScroll: true });
      replay.hidden = instant;
    }
  }

  buttons.forEach((button, i) => {
    button.addEventListener('click', () => { select(i); trace(); });
    reports[i].querySelector('.trace')!.addEventListener('click', trace);
  });
  motion.addEventListener('change', updateMotion);
  window.addEventListener('icespire:motion', updateMotion);
  updateMotion();

  // A matching claim can contain several reports. A character may have
  // heard only one of them, so filter each path separately as well.
  return (character: string, role: string) => {
    reports.forEach((report, i) => {
      const claim = document.getElementById(report.dataset.claim!);
      const people = report.dataset[role || 'people']!;
      buttons[i].hidden = !claim || claim.hidden ||
        (character ? !people.split(' ').includes(character) : !people);
    });
    const first = buttons.findIndex(button => !button.hidden);
    root.hidden = first < 0;
    controls.hidden = buttons.filter(button => !button.hidden).length < 2;
    if (!root.hidden) select(buttons[current].hidden ? first : current);
  };
}

const root = document.querySelector<HTMLElement>('.battle-map')!;
const focus = document.querySelector<HTMLButtonElement>('#battle-focus')!;
const tools = document.querySelector<HTMLButtonElement>('#battle-focus-tools')!;
const laptop = matchMedia('(min-width: 841px)');

// Keep the DM's layout choice across a private preview. Never move the
// camera or request browser full screen, which can interfere with the TV.
let available = false;
let active = false;
let sidebar = false;

function update() {
  const focused = available && active;
  focus.hidden = !available || !laptop.matches;
  focus.setAttribute('aria-pressed', String(focused));
  focus.title = focused ? 'Exit focus mode (X)' : 'Focus mode (X)';
  tools.hidden = !focused;
  tools.setAttribute('aria-expanded', String(focused && sidebar));
  root.toggleAttribute('data-focus', focused);
  root.toggleAttribute('data-sidebar', focused && sidebar);
}

focus.onclick = () => {
  if (focus.hidden) return;
  active = !active;
  sidebar = false;
  update();
  if (active) window.scrollTo(0, 0);
};
tools.onclick = () => {
  sidebar = !sidebar;
  update();
};
laptop.addEventListener('change', () => {
  active = sidebar = false;
  update();
});

export function syncFocus(inLibrary: boolean, preview: boolean, guide: boolean) {
  const enabled = !inLibrary && !preview && !guide;
  if (inLibrary || guide) active = sidebar = false;
  if (enabled === available) return;
  available = enabled;
  update();
}

/** On phones the places sit behind a Menu button: it opens a small list, and closes again after a choice. */
import { byId } from './dom';

export function setupMenu(): void {
  const button = byId('menu-btn');
  const nav = byId('places');
  const bar = button?.closest<HTMLElement>('.bar');
  if (!button || !nav || !bar) return;

  const setOpen = (open: boolean) => {
    bar.classList.toggle('menu-open', open);
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  button.addEventListener('click', () => setOpen(!bar.classList.contains('menu-open')));
  // picking a place (or anything else in the menu) closes it
  nav.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) setOpen(false);
  });
  // so does tapping anywhere else
  document.addEventListener('click', (e) => {
    if (e.target instanceof Node && !bar.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
}

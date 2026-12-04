/**
 * The loading splash (set up by a small inline script in index.html) and the switch between the
 * 3D world and the plain text version.
 */
import { byId } from './dom';

/** The first frame is on screen: fade the splash away. */
export function finishBoot(): void {
  const root = document.documentElement;
  root.classList.add('boot-fade');
  root.classList.remove('booting');
  setTimeout(() => root.classList.remove('boot-fade'), 800);
}

/** Something went wrong: show the text version right away. */
export function abortBoot(): void {
  document.documentElement.classList.remove('booting');
}

/** The world is running: leave the text version. */
export function enterWorldMode(): void {
  document.body.classList.remove('plain');
  document.body.classList.add('world-ready');
}

export function isTextMode(): boolean {
  return document.body.classList.contains('plain');
}

/** The "Read as text" / "Back to the world" button. */
export function setupTextModeToggle(): void {
  byId('toggle')?.addEventListener('click', function (this: HTMLElement) {
    const plain = document.body.classList.toggle('plain');
    const long = this.querySelector('.long');
    const short = this.querySelector('.short');
    if (long) long.textContent = plain ? 'Back to the world' : 'Read as text';
    if (short) short.textContent = plain ? 'World' : 'Text';
    window.scrollTo(0, 0);
  });
}

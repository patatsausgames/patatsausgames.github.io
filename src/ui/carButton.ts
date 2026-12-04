/** The Patatbak button in the top bar: appears once it's unlocked, gets you in and out. */
import { byId } from './dom';

export class CarButton {
  private readonly el = byId<HTMLButtonElement>('car-btn');

  constructor(onPress: () => void) {
    this.el?.addEventListener('click', () => {
      onPress();
      this.el?.blur(); // so Space goes to the handbrake, not to this button
    });
  }

  show(): void {
    if (this.el) this.el.hidden = false;
  }

  setDriving(driving: boolean): void {
    this.el?.setAttribute('aria-pressed', driving ? 'true' : 'false');
    document.body.classList.toggle('driving', driving);
  }
}

/** The controls hint at the top. It stays until someone has actually walked around for a bit. */
import { byId } from './dom';

const WALK_BEFORE_HIDING = 6;

export class Hint {
  private readonly el = byId('hint');
  hidden = false;
  private walkedFor = 0;

  constructor() {
    byId('hint-close')?.addEventListener('click', () => this.hide(true));
    byId('help')?.addEventListener('click', () => {
      this.hidden = !this.hidden;
      this.el?.classList.toggle('gone', this.hidden);
      this.walkedFor = 0;
    });
  }

  hide(force = false): void {
    if (this.hidden || (!force && this.walkedFor < WALK_BEFORE_HIDING)) return;
    this.hidden = true;
    this.el?.classList.add('gone');
  }

  update(dt: number, walking: boolean): void {
    if (walking) this.walkedFor += dt;
    if (this.walkedFor > WALK_BEFORE_HIDING) this.hide();
  }
}

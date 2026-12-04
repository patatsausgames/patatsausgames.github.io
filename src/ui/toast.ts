/** Short messages that pop up and go away by themselves. */
import { byId } from './dom';

export class Toast {
  private readonly el = byId('toast');
  private timeLeft = 0;

  /** `html` may contain <b> for a heading line. */
  show(html: string, seconds = 3): void {
    if (!this.el) return;
    this.el.innerHTML = html;
    this.el.classList.add('show');
    this.timeLeft = seconds;
  }

  /** Show it after a short pause (so it doesn't cover the click that caused it). */
  showSoon(html: string, seconds = 3, delayMs = 400): void {
    setTimeout(() => this.show(html, seconds), delayMs);
  }

  update(dt: number): void {
    if (this.timeLeft <= 0) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) this.el?.classList.remove('show');
  }
}

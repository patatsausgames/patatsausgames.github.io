/** The "Quests" button and its dropdown log. */
import type { QuestBook } from '../game/questBook';
import { byId } from './dom';

export class QuestLogView {
  private readonly button = byId('quests-btn');
  private readonly log = byId('quest-log');
  private throttle = 0;

  constructor(private readonly book: QuestBook) {
    this.button?.addEventListener('click', () => {
      const open = this.log?.classList.toggle('open') ?? false;
      this.button?.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    this.render();
  }

  render(): void {
    if (!this.log) return;
    const counter = this.button?.querySelector('b');
    if (counter) counter.textContent = `${this.book.doneCount}/${this.book.quests.length}`;
    const entries = this.book.entries();
    this.log.innerHTML = entries.length
      ? '<ul>' +
        entries
          .map(
            (e) => `<li class="${e.status}${e.ready ? ' ready' : ''}"><b>${e.title}</b><span>${e.detail}</span></li>`,
          )
          .join('') +
        '</ul>'
      : '<p>No quests yet. Talk to the fries with a <b>!</b> above their heads.</p>';
  }

  /** Re-render about once a second (for progress that changes while you play). */
  renderEvery(dt: number): void {
    this.throttle -= dt;
    if (this.throttle > 0) return;
    this.throttle = 1;
    this.render();
  }
}

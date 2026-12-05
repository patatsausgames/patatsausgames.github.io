/**
 * The info cards (welcome, studio, game, contact, chat): only the one for where you are shows.
 * On phones a card folds down to its title while you walk (see world.css), and opens again
 * when you arrive somewhere new or tap it.
 */
export class SpotCards {
  private readonly cards = new Map<string, HTMLElement>();
  private active: string | null = null;

  constructor() {
    document.querySelectorAll<HTMLElement>('[data-spot]').forEach((el) => {
      if (!el.dataset.spot) return;
      this.cards.set(el.dataset.spot, el);
      el.addEventListener('click', (e) => {
        if (!el.classList.contains('collapsed')) return;
        el.classList.remove('collapsed');
        e.stopPropagation();
      });
    });
  }

  /** Fold the open card down to its title (the chat card stays open: you need to read it). */
  collapse(): void {
    if (!this.active || this.active === 'talk') return;
    this.cards.get(this.active)?.classList.add('collapsed');
  }

  show(key: string | null): void {
    if (key === this.active) return;
    this.active = key;
    for (const [k, el] of this.cards) {
      el.classList.toggle('active', k === key);
      el.classList.remove('collapsed');
    }
    document
      .querySelectorAll<HTMLElement>('[data-go]')
      .forEach((b) => b.setAttribute('aria-current', b.dataset.go === key ? 'true' : 'false'));
  }
}

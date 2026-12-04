/** The info cards (welcome, studio, game, contact, chat): only the one for where you are shows. */
export class SpotCards {
  private readonly cards = new Map<string, HTMLElement>();
  private active: string | null = null;

  constructor() {
    document.querySelectorAll<HTMLElement>('[data-spot]').forEach((el) => {
      if (el.dataset.spot) this.cards.set(el.dataset.spot, el);
    });
  }

  show(key: string | null): void {
    if (key === this.active) return;
    this.active = key;
    for (const [k, el] of this.cards) el.classList.toggle('active', k === key);
    document
      .querySelectorAll<HTMLElement>('[data-go]')
      .forEach((b) => b.setAttribute('aria-current', b.dataset.go === key ? 'true' : 'false'));
  }
}

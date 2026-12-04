/** The chat card. On wide screens it becomes a comic speech bubble above the fry who's talking. */
import { type Camera, Vector3 } from 'three';
import { PLANET_RADIUS } from '../config';
import { byId } from './dom';

const NARROW_SCREEN = 760;
const HEAD_HEIGHT = 1.95;
/** The bubble only follows moves bigger than this (px), so the buttons hold still while you click them. */
const FOLLOW_THRESHOLD = 24;

export class DialogueView {
  private readonly card = byId('talk');
  private readonly name = byId('talk-name');
  private readonly line = byId('talk-line');
  private readonly next = byId<HTMLButtonElement>('talk-next');
  private readonly bye = byId<HTMLButtonElement>('talk-bye');
  private readonly head = new Vector3();
  private bubbleX = 0;
  private bubbleY = 0;

  constructor(onNext: () => void, onBye: () => void) {
    this.next?.addEventListener('click', onNext);
    this.bye?.addEventListener('click', onBye);
  }

  show(speaker: string, dotColor: string, html: string, isLast: boolean): void {
    if (this.name) {
      this.name.textContent = speaker;
      this.name.style.setProperty('--dot', dotColor);
    }
    if (this.line) this.line.innerHTML = html;
    if (this.next) this.next.textContent = isLast ? 'Bye!' : 'Next';
    if (this.bye) this.bye.hidden = isLast;
  }

  hide(): void {
    this.card?.classList.remove('as-bubble');
  }

  /**
   * Hang the card above the speaker (their pivot, and the ground height they stand on); `topSpace` keeps it
   * clear of the bar (and the hint) at the top.
   */
  placeAbove(
    speaker: { localToWorld(v: Vector3): Vector3 },
    groundHeight: number,
    camera: Camera,
    topSpace: number,
  ): void {
    const card = this.card;
    if (!card) return;
    if (window.innerWidth < NARROW_SCREEN) {
      card.classList.remove('as-bubble');
      return;
    }
    const head = speaker.localToWorld(this.head.set(0, PLANET_RADIUS + HEAD_HEIGHT + groundHeight, 0)).project(camera);
    if (head.z > 1 || Math.abs(head.x) > 1.1 || Math.abs(head.y) > 1.1) {
      card.classList.remove('as-bubble');
      return;
    }
    const x = (head.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-head.y * 0.5 + 0.5) * window.innerHeight;
    const height = card.offsetHeight || 180;
    const bx = Math.round(Math.min(Math.max(x, 190), window.innerWidth - 190));
    const by = Math.round(Math.min(Math.max(y, height + topSpace), window.innerHeight - 10));
    if (
      !card.classList.contains('as-bubble') ||
      Math.abs(bx - this.bubbleX) > FOLLOW_THRESHOLD ||
      Math.abs(by - this.bubbleY) > FOLLOW_THRESHOLD
    ) {
      this.bubbleX = bx;
      this.bubbleY = by;
      card.style.setProperty('--bx', `${bx}px`);
      card.style.setProperty('--by', `${by}px`);
    }
    card.classList.add('as-bubble');
  }
}

/**
 * Drag across the world to swing the camera around your fry (mouse or finger). A drag isn't
 * a click: the click that ends it is swallowed, so you don't also walk somewhere.
 */

/** Pixels of movement before a press counts as a drag rather than a tap. */
const DRAG_THRESHOLD = 8;
/** Radians of camera swing per pixel dragged. */
const SWING_PER_PIXEL = 0.008;

export class CameraDrag {
  private pointerId: number | null = null;
  private startX = 0;
  private lastX = 0;
  private dragging = false;
  private swallowClick = false;

  constructor(
    canvas: HTMLCanvasElement,
    /** Turn the camera by this many radians (positive = to the left). */
    private readonly swing: (radians: number) => void,
    /** Dragging is off while this says so (e.g. in the Patatbak, where steering turns the view). */
    private readonly enabled: () => boolean,
  ) {
    canvas.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      this.pointerId = e.pointerId;
      this.startX = this.lastX = e.clientX;
      this.dragging = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointerId || !this.enabled()) return;
      if (!this.dragging && Math.abs(e.clientX - this.startX) > DRAG_THRESHOLD) {
        this.dragging = true;
        canvas.setPointerCapture?.(e.pointerId);
        canvas.classList.add('dragging');
      }
      if (!this.dragging) return;
      this.swing((e.clientX - this.lastX) * SWING_PER_PIXEL);
      this.lastX = e.clientX;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.pointerId) return;
      this.swallowClick = this.dragging;
      this.pointerId = null;
      this.dragging = false;
      canvas.classList.remove('dragging');
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  /** True once for the click that ends a drag. */
  takeSwallowedClick(): boolean {
    const swallow = this.swallowClick;
    this.swallowClick = false;
    return swallow;
  }
}

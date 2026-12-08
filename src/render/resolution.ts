/**
 * Keeps the frame rate up on slower devices by drawing fewer pixels: every second it looks at the
 * frame rate, and drops the render resolution a step when it's too low (and raises it again, a few
 * times at most, when there's room). Sharp screens are the expensive ones, so they start a bit lower.
 */
import type { WebGLRenderer } from 'three';

/** Never below this many pixels per CSS pixel: past that it gets blurry rather than faster. */
const MIN_RATIO = 0.75;
const STEP = 0.25;
const TOO_SLOW = 45;
const ROOM_TO_SPARE = 58;
/** At most this many steps back up, so it doesn't keep flipping between two settings. */
const MAX_RAISES = 2;

export class ResolutionGovernor {
  private ratio: number;
  private readonly cap: number;
  private frames = 0;
  private elapsed = 0;
  /** Seconds since the last change (starts negative: give the page time to settle after loading). */
  private settled = -3;
  private raises = 0;

  constructor(
    private readonly renderer: WebGLRenderer,
    touchScreen: boolean,
    /** Off for still renders (the social preview image), which should keep full resolution. */
    private readonly enabled = true,
  ) {
    this.cap = Math.min(window.devicePixelRatio, 2);
    this.ratio = touchScreen ? Math.min(this.cap, 1.5) : this.cap;
    renderer.setPixelRatio(this.ratio);
  }

  /** Call once a frame with the real frame time. */
  update(dt: number): void {
    if (!this.enabled) return;
    this.frames++;
    this.elapsed += dt;
    this.settled += dt;
    if (this.elapsed < 1) return;
    const fps = this.frames / this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    if (this.settled < 2) return;
    if (fps < TOO_SLOW && this.ratio > MIN_RATIO) this.set(this.ratio - STEP);
    else if (fps > ROOM_TO_SPARE && this.ratio < this.cap && this.raises < MAX_RAISES && this.settled > 6) {
      this.raises++;
      this.set(this.ratio + STEP);
    }
  }

  private set(ratio: number): void {
    this.ratio = Math.max(MIN_RATIO, Math.min(this.cap, ratio));
    this.renderer.setPixelRatio(this.ratio); // keeps the canvas size, redraws at the new resolution
    this.settled = 0;
  }
}

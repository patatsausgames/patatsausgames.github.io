/** The windmill's sails turn slowly, and much faster for a while after a click. */
import type { Group } from 'three';

const IDLE_SPEED = 0.6;
const PUSH = 9;

export class WindmillSails {
  private boost = 0;

  constructor(
    private readonly sails: Group,
    private readonly reduceMotion: boolean,
  ) {}

  push(): void {
    this.boost = PUSH;
  }

  update(dt: number): void {
    this.boost *= Math.pow(0.35, dt);
    // with reduced motion the sails only turn when pushed
    this.sails.rotation.z -= dt * (this.reduceMotion ? this.boost : IDLE_SPEED + this.boost);
  }
}

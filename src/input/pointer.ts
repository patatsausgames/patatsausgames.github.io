/** Clicks and taps on the world: on things to interact with them, on the ground to walk there. */
import { type Camera, type Object3D, Raycaster, Vector2, type Vector3 } from 'three';
import { type Interaction, interactionOf } from '../world/interactions';

export interface PointerActions {
  /** Ignore this click (it ended a camera drag). */
  ignoreClick?(): boolean;
  /** Something was clicked (any click hides the hint). */
  clicked(): void;
  interact(interaction: Interaction): void;
  /** Bare ground at this direction. */
  walkTo(dir: Vector3): void;
}

export class Pointer {
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly targets: () => Object3D[],
    private readonly actions: PointerActions,
  ) {
    canvas.addEventListener('click', (e) => this.onClick(e));
  }

  private onClick(e: MouseEvent): void {
    if (this.actions.ignoreClick?.()) return;
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    // three.js also hits hidden things (like the Patatbak before it's unlocked): skip those
    const hit = this.raycaster.intersectObjects(this.targets(), true).find((h) => isShown(h.object));
    if (!hit) return;
    this.actions.clicked();
    const interaction = interactionOf(hit.object);
    if (interaction) this.actions.interact(interaction);
    else this.actions.walkTo(hit.point.clone().normalize());
  }
}

/** Visible, and so are all its parents. */
function isShown(obj: Object3D | null): boolean {
  for (let o = obj; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** What happens when you click or tap something in the world is decided by a tag on it. */
import type { Object3D } from 'three';

export type LandmarkKey = 'welcome' | 'studio' | 'game' | 'contact';

export type Interaction =
  | { kind: 'player' }
  | { kind: 'landmark'; key: LandmarkKey }
  | { kind: 'tree'; index: number }
  | { kind: 'pond' }
  | { kind: 'npc'; index: number }
  | { kind: 'vehicle' };

/** Tag `root` and everything inside it. */
export function tagInteraction(root: Object3D, interaction: Interaction): void {
  root.traverse((o) => {
    o.userData.interaction = interaction;
  });
}

export function interactionOf(obj: Object3D): Interaction | undefined {
  return obj.userData.interaction as Interaction | undefined;
}

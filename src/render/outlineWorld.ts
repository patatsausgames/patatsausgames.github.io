import { InstancedMesh, type Object3D, type Scene } from 'three';
import { addOutlines } from './outlines';

/** Ink outlines on everything in the scene, except what's listed (and instanced grass, flowers and tulips). */
export function outlineWorld(scene: Scene, except: Object3D[]): void {
  for (const child of scene.children.slice()) {
    if (except.includes(child) || child instanceof InstancedMesh) continue;
    addOutlines(child);
  }
}

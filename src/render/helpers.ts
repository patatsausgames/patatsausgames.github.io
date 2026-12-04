import type { Object3D } from 'three';

/** Set a position and hand the object back, which keeps the model builders short. */
export function at<T extends Object3D>(obj: T, x: number, y: number, z: number): T {
  obj.position.set(x, y, z);
  return obj;
}

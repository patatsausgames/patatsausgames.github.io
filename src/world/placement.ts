/** Standing things upright on the round planet. */
import { Matrix4, type Object3D, Vector3 } from 'three';
import { PLANET_RADIUS } from '../config';
import { UP } from '../math/sphere';
import type { Ground } from './ground';

export interface PlaceOptions {
  /** World direction the object's local +z should point toward (projected onto the ground). */
  face?: Vector3;
  /** Extra turn around the local up axis, radians. */
  yaw?: number;
  /** Extra height above the ground. */
  lift?: number;
  /** Sit on the ground (default) or on the base radius. */
  onGround?: boolean;
}

const basis = new Matrix4();

export class Placer {
  constructor(private readonly ground: Ground) {}

  /** Put `obj` on the planet at direction `dir`, with its local +y pointing away from the centre. */
  place<T extends Object3D>(
    obj: T,
    dir: Vector3,
    { face = UP, yaw = 0, lift = 0, onGround = true }: PlaceOptions = {},
  ): T {
    const y = dir.clone().normalize();
    let forward = face.clone().sub(y.clone().multiplyScalar(y.dot(face)));
    if (forward.lengthSq() < 1e-6) forward = new Vector3(0, 0, 1).sub(y.clone().multiplyScalar(y.z));
    forward.normalize();
    const x = new Vector3().crossVectors(y, forward);
    basis.makeBasis(x, y, forward);
    obj.quaternion.setFromRotationMatrix(basis);
    if (yaw) obj.rotateY(yaw);
    obj.position.copy(y).multiplyScalar(PLANET_RADIUS + lift + (onGround ? this.ground.heightAt(y) : 0));
    return obj;
  }
}

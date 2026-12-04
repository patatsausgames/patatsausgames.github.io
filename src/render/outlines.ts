/**
 * Comic ink outlines with the "inverted hull" trick: every mesh gets a slightly bigger copy
 * of itself that only shows its back faces, in ink.
 */
import { BackSide, type Material, Mesh, MeshBasicMaterial, type Object3D, Vector3 } from 'three';
import { INK } from '../config';

export const outlineMaterial = new MeshBasicMaterial({ color: INK, side: BackSide });

/** Flat shapes have no back to show. */
const FLAT_GEOMETRIES = new Set(['PlaneGeometry', 'CircleGeometry', 'RingGeometry']);

/** Mark a mesh so it never gets an outline (thin details that would turn into ink blobs). */
export function noOutline<T extends Object3D>(obj: T): T {
  obj.userData.noOutline = true;
  return obj;
}

/** Give every eligible mesh under `root` an outline about `thickness` world units thick. */
export function addOutlines(root: Object3D, thickness = 0.045, material: Material = outlineMaterial): void {
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    if (
      o instanceof Mesh &&
      !('isInstancedMesh' in o && o.isInstancedMesh) &&
      !o.userData.isOutline &&
      !o.userData.noOutline &&
      !FLAT_GEOMETRIES.has(o.geometry.type)
    ) {
      meshes.push(o);
    }
  });
  root.updateMatrixWorld(true);
  const scale = new Vector3();
  for (const m of meshes) {
    m.geometry.computeBoundingSphere();
    m.getWorldScale(scale);
    const radius = Math.max((m.geometry.boundingSphere?.radius ?? 0) * Math.max(scale.x, scale.y, scale.z), 0.05);
    const hull = new Mesh(m.geometry, material);
    hull.scale.setScalar(1 + thickness / radius);
    hull.userData = { ...m.userData, isOutline: true };
    m.add(hull);
  }
}

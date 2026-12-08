/**
 * Static batching: scenery that never moves and can't be clicked (bridges, houses, rocks, roads)
 * is merged into one mesh per material, outlines included. A few hundred draw calls become a few
 * dozen, which is what phones struggle with most.
 */
import { type BufferGeometry, type Material, Mesh, type Object3D, type Scene } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Mark something to be merged into the static batches. Only for things that never move and aren't clicked. */
export function markStatic<T extends Object3D>(obj: T): T {
  obj.userData.batch = true;
  return obj;
}

interface Bucket {
  material: Material;
  castShadow: boolean;
  receiveShadow: boolean;
  geometries: BufferGeometry[];
}

/** Merge every marked top-level object (call once the outlines are on). Returns how many meshes went in. */
export function batchStatic(scene: Scene): number {
  scene.updateMatrixWorld(true);
  const buckets = new Map<string, Bucket>();
  const marked = scene.children.filter((c) => c.userData.batch);
  let merged = 0;
  for (const root of marked) {
    root.traverse((o) => {
      if (!(o instanceof Mesh) || 'isInstancedMesh' in o || Array.isArray(o.material) || !o.visible) return;
      const material = o.material as Material;
      const key = `${material.uuid}|${o.castShadow}|${o.receiveShadow}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material, castShadow: o.castShadow, receiveShadow: o.receiveShadow, geometries: [] };
        buckets.set(key, bucket);
      }
      bucket.geometries.push(flatten(o, 'map' in material && material.map !== null));
      merged++;
    });
    scene.remove(root);
  }
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.geometries);
    if (!geometry) continue;
    const mesh = new Mesh(geometry, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.matrixAutoUpdate = false;
    mesh.raycast = () => {};
    mesh.userData.noOutline = true;
    scene.add(mesh);
  }
  return merged;
}

/** The mesh's geometry in world space, with the same attributes as every other piece in its bucket. */
function flatten(mesh: Mesh, keepUv: boolean): BufferGeometry {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && !(keepUv && name === 'uv')) g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  g.morphAttributes = {};
  g.clearGroups();
  return g.applyMatrix4(mesh.matrixWorld);
}

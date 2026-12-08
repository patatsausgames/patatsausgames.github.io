/**
 * Props that appear many times (lamp posts, poplars, reeds, fence posts) drawn as instanced meshes:
 * one draw call per part, plus one for its ink outline, however many there are.
 */
import type { Matrix4 } from 'three';
import { type BufferGeometry, Color, Group, InstancedMesh, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './materials';
import { outlineMaterial } from './outlines';

export interface KitPart {
  geometry: BufferGeometry;
  /** A colour (shared toon material) or a material of its own (e.g. one that glows at night). */
  material: number | Material;
  /** Ink outline (default true). */
  outline?: boolean;
  /** Casts a shadow (default true). */
  shadow?: boolean;
}

/** Ink thickness in world units, as for regular meshes. */
const OUTLINE = 0.045;

/** Merge pieces into one geometry, each moved by its own matrix (or placed at x, y, z). */
export function mergePieces(pieces: [BufferGeometry, Matrix4 | [number, number, number]][]): BufferGeometry {
  return mergeGeometries(
    pieces.map(([g, m]) => {
      const flat = g.index ? g.toNonIndexed() : g.clone();
      flat.deleteAttribute('uv');
      return Array.isArray(m) ? flat.translate(...m) : flat.applyMatrix4(m);
    }),
  );
}

/** A slightly bigger copy, grown from its own middle, for the inverted-hull outline. */
function hullOf(geometry: BufferGeometry, scale: number): BufferGeometry {
  geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere!;
  const grow = 1 + OUTLINE / Math.max(sphere.radius * scale, 0.05);
  const c = sphere.center;
  return geometry.clone().translate(-c.x, -c.y, -c.z).scale(grow, grow, grow).translate(c.x, c.y, c.z);
}

export class PropKit {
  private readonly matrices: Matrix4[] = [];
  private readonly tints: (Map<number, number> | null)[] = [];

  /** `typicalScale` is how big the instances usually are, so the outlines come out the right thickness. */
  constructor(
    private readonly parts: KitPart[],
    private readonly typicalScale = 1,
  ) {}

  get count(): number {
    return this.matrices.length;
  }

  /** Add one, placed like `obj` (copy its world matrix). `tints` maps part index to a colour for this one. */
  add(obj: Object3D, tints?: Record<number, number>): void {
    obj.updateMatrix();
    this.matrices.push(obj.matrix.clone());
    this.tints.push(tints ? new Map(Object.entries(tints).map(([k, v]) => [Number(k), v])) : null);
  }

  /** All the instanced meshes, ready to add to the scene. */
  build(): Group {
    const group = new Group();
    const color = new Color();
    this.parts.forEach((part, p) => {
      const material = typeof part.material === 'number' ? paint(0xffffff) : part.material;
      const tinted = typeof part.material === 'number' || this.tints.some((t) => t?.has(p));
      const mesh = new InstancedMesh(part.geometry, material, Math.max(1, this.count));
      mesh.count = this.count;
      mesh.castShadow = part.shadow ?? true;
      mesh.receiveShadow = true;
      this.matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        if (tinted) {
          const fallback = typeof part.material === 'number' ? part.material : 0xffffff;
          mesh.setColorAt(i, color.setHex(this.tints[i]?.get(p) ?? fallback));
        }
      });
      mesh.computeBoundingSphere();
      mesh.raycast = () => {};
      group.add(mesh);
      if (part.outline ?? true) {
        const hull = new InstancedMesh(hullOf(part.geometry, this.typicalScale), outlineMaterial, mesh.count || 1);
        hull.count = this.count;
        this.matrices.forEach((m, i) => hull.setMatrixAt(i, m));
        hull.computeBoundingSphere();
        hull.raycast = () => {};
        group.add(hull);
      }
    });
    return group;
  }
}

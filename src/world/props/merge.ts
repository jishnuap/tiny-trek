/**
 * Small props built from several primitives, merged into one mesh (one draw call) with the
 * colours baked into vertex colours.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A part: geometry already placed in the prop's space, and its colour. */
export type Part = [THREE.BufferGeometry, string];

export function mergeParts(
  parts: Part[],
  opts: THREE.MeshStandardMaterialParameters = {},
): THREE.Mesh {
  const c = new THREE.Color();
  const geos = parts.map(([g, color]) => {
    const flat = g.index ? g.toNonIndexed() : g;
    // Keep the attributes every part has (some primitives lack uvs after edits).
    for (const name of Object.keys(flat.attributes)) {
      if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
    }
    c.set(color);
    const n = flat.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return flat;
  });
  const mesh = new THREE.Mesh(
    mergeGeometries(geos),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...opts }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Bakes the still meshes under `root` into as few draw calls as possible: one mesh per
 * material, shadow setting and `cell`-sized square of the garden (so what's out of sight is
 * still skipped). Materials in `plain` differ only in colour; they share one material with the
 * colours baked into the vertices. Invisible meshes (collider stand-ins) are dropped.
 * Anything in `keep` (or inside it) moves or toggles later and is left alone.
 */
export function mergeStatic(
  root: THREE.Object3D,
  opts: {
    cell?: number;
    plain?: ReadonlySet<THREE.Material>;
    keep?: ReadonlySet<THREE.Object3D>;
  } = {},
): void {
  const { cell = 90, plain = new Set(), keep = new Set() } = opts;
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map<string, { geos: THREE.BufferGeometry[]; like: THREE.Mesh }>();
  const done: THREE.Object3D[] = [];
  const centre = new THREE.Vector3();

  const visit = (o: THREE.Object3D) => {
    if (keep.has(o)) return;
    for (const c of [...o.children]) visit(c);
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || o.children.length) return;
    const mat = mesh.material;
    if (Array.isArray(mat)) return;
    if (!mesh.visible) {
      done.push(mesh);
      return;
    }
    const m = toRoot.clone().multiply(mesh.matrixWorld);
    // Mirrored meshes would turn inside out; see-through ones rely on being sorted.
    if (m.determinant() < 0 || mat.transparent) return;
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const colour = plain.has(mat) ? (mat as THREE.MeshStandardMaterial).color : null;
    if (colour) {
      for (const name of Object.keys(geo.attributes)) {
        if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
      }
      const n = geo.attributes.position.count;
      const cols = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) colour.toArray(cols, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    }
    geo.applyMatrix4(m);
    geo.computeBoundingBox();
    geo.boundingBox!.getCenter(centre);
    const key = [
      colour ? 'plain' : mat.uuid,
      mesh.castShadow,
      mesh.receiveShadow,
      Math.floor(centre.x / cell),
      Math.floor(centre.z / cell),
      Object.keys(geo.attributes).sort().join(),
    ].join('|');
    const b = buckets.get(key);
    if (b) b.geos.push(geo);
    else buckets.set(key, { geos: [geo], like: mesh });
    done.push(mesh);
  };
  visit(root);

  for (const o of done) o.removeFromParent();
  let shared: THREE.MeshStandardMaterial | null = null;
  for (const { geos, like } of buckets.values()) {
    let material = like.material as THREE.Material;
    if (plain.has(material)) {
      if (!shared) {
        shared = (material as THREE.MeshStandardMaterial).clone();
        shared.color.set('#ffffff');
        shared.vertexColors = true;
      }
      material = shared;
    }
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = like.castShadow;
    mesh.receiveShadow = like.receiveShadow;
    mesh.name = 'static';
    root.add(mesh);
  }
}

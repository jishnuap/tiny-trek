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

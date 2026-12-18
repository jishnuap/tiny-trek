import * as THREE from 'three';
import type { Physics } from '../core/physics';
import { palette } from '../render/palette';
import { HALF, heightAt, PATH_POINTS, WORLD } from './layout';

/** Distance from (x, z) to the pebble-path polyline. */
export function pathDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < PATH_POINTS.length - 1; i++) {
    const [ax, az] = PATH_POINTS[i];
    const [bx, bz] = PATH_POINTS[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

export interface TerrainOptions {
  /** Grid spacing in world units. */
  step?: number;
  /** Half-size of the rendered terrain (extends beyond the playable area for scenery). */
  extent?: number;
}

/** Builds the terrain mesh (vertex-coloured graybox) and its trimesh collider. */
export function createTerrain(
  physics: Physics,
  { step = 1.5, extent = HALF + 40 }: TerrainOptions = {},
): THREE.Mesh {
  const n = Math.ceil((extent * 2) / step) + 1;
  const positions = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -extent + i * step;
      const z = -extent + j * step;
      const o = (j * n + i) * 3;
      positions[o] = x;
      positions[o + 1] = heightAt(x, z);
      positions[o + 2] = z;
    }
  }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices.set([a, c, b, b, c, d], k);
      k += 6;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  // Graybox colouring: moss on flat ground, earth on cliffs, pebbles under water, soil on the path.
  const normals = geometry.getAttribute('normal');
  const colors = new Float32Array(n * n * 3);
  const moss = new THREE.Color(palette.moss);
  const mossLit = new THREE.Color(palette.mossLit);
  const cliff = new THREE.Color(palette.soil);
  const bed = new THREE.Color(palette.stone);
  const path = new THREE.Color(palette.soil).lerp(new THREE.Color(palette.stonePath), 0.35);
  const c = new THREE.Color();
  for (let v = 0; v < n * n; v++) {
    const x = positions[v * 3];
    const y = positions[v * 3 + 1];
    const z = positions[v * 3 + 2];
    const ny = normals.getY(v);
    c.copy(moss).lerp(mossLit, 0.5 + 0.5 * Math.sin(x * 0.05) * Math.cos(z * 0.04));
    const pd = pathDistance(x, z);
    if (pd < 3) c.lerp(path, 1 - Math.max(0, pd - 1.5) / 1.5);
    if (ny < 0.8) c.lerp(cliff, Math.min(1, (0.8 - ny) / 0.25));
    if (y < WORLD.waterLevel + 0.4) c.lerp(bed, Math.min(1, (WORLD.waterLevel + 0.4 - y) / 0.8));
    colors.set([c.r, c.g, c.b], v * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  mesh.name = 'terrain';
  mesh.receiveShadow = true;

  physics.addTrimesh(geometry);
  return mesh;
}

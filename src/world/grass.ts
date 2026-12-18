/**
 * Placeholder giant grass: one instanced blade mesh scattered around the garden, so the
 * graybox already reads at the right scale. M2 replaces it with the shader grass system.
 */
import * as THREE from 'three';
import { palette } from '../render/palette';
import {
  BRIDGE,
  HALF,
  heightAt,
  MUSHROOM_HILL,
  PLATEAU,
  PORCH,
  streamDistance,
  TREE,
  WORLD,
} from './layout';
import { pathDistance } from './terrain';

function bladeGeometry(): THREE.BufferGeometry {
  // A gently curved, tapering blade 1 unit tall, facing +z.
  const pts: number[] = [];
  const rows = 4;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const w = 0.5 * (1 - t) ** 0.8;
    const bend = 0.35 * t * t;
    pts.push(-w, t, bend, w, t, bend);
  }
  const idx: number[] = [];
  for (let r = 0; r < rows; r++) {
    const a = r * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Deterministic PRNG so the garden looks the same every visit. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blocked(x: number, z: number): boolean {
  if (streamDistance(x, z) < WORLD.channelOuter + 1.5) return true;
  if (pathDistance(x, z) < 4) return true;
  if (Math.hypot(x - TREE.x, z - TREE.z) < TREE.radius + 2) return true;
  if (x > PORCH.xMin - 6 && x < PORCH.xMax + 6 && z > PORCH.zMin - 4 && z < PORCH.zMax + 16)
    return true;
  if (Math.abs(z - BRIDGE.z) < 6 && Math.abs(x - BRIDGE.cx) < BRIDGE.halfLength + 6) return true;
  // Keep the climbing areas readable.
  if (Math.hypot(x - MUSHROOM_HILL.cx, z - MUSHROOM_HILL.cz) < MUSHROOM_HILL.edges[0] + 4)
    return true;
  if (x > PLATEAU.xMin - 2 && z < PLATEAU.zMax + 2 && x < 140 && z > -140) return true;
  return false;
}

export function createGrass(count = 2600): THREE.InstancedMesh {
  const rand = mulberry32(1234);
  const mesh = new THREE.InstancedMesh(
    bladeGeometry(),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide }),
    count,
  );
  const base = new THREE.Color(palette.grassBlade);
  const tip = new THREE.Color(palette.grassTip);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 20) {
    tries++;
    // Denser towards the edges of the garden, where the tall grass walls are.
    let x = (rand() * 2 - 1) * HALF;
    let z = (rand() * 2 - 1) * HALF;
    if (rand() < 0.45) {
      const side = Math.floor(rand() * 3);
      const along = (rand() * 2 - 1) * HALF;
      const inset = HALF - rand() * 18;
      [x, z] = side === 0 ? [-inset, along] : side === 1 ? [inset, along] : [along, inset];
    }
    if (blocked(x, z)) continue;
    const h = 7 + rand() * 12;
    e.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    q.setFromEuler(e);
    m.compose(
      new THREE.Vector3(x, heightAt(x, z) - 0.2, z),
      q,
      new THREE.Vector3(h * 0.12, h, h * 0.12),
    );
    mesh.setMatrixAt(placed, m);
    mesh.setColorAt(placed, c.copy(base).lerp(tip, rand() * 0.6));
    placed++;
  }
  mesh.count = placed;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'grass';
  return mesh;
}

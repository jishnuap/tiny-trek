import * as THREE from 'three';
import { palette } from '../render/palette';
import { STREAM_SAMPLES, WORLD } from './layout';

/** Flat translucent ribbon following the stream centreline at water level. */
export function createWater(): THREE.Mesh {
  const s = STREAM_SAMPLES;
  const halfWidth = WORLD.channelOuter;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const [x, z] = s[i];
    const [ax, az] = s[Math.max(0, i - 1)];
    const [bx, bz] = s[Math.min(s.length - 1, i + 1)];
    let tx = bx - ax;
    let tz = bz - az;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    // Perpendicular (pointing east-ish).
    const px = tz;
    const pz = -tx;
    positions.push(x - px * halfWidth, WORLD.waterLevel, z - pz * halfWidth);
    positions.push(x + px * halfWidth, WORLD.waterLevel, z + pz * halfWidth);
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Make sure the surface faces up regardless of winding.
  const nrm = geometry.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: palette.water,
      transparent: true,
      opacity: 0.72,
      roughness: 0.15,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
  mesh.name = 'water';
  mesh.renderOrder = 1;
  return mesh;
}

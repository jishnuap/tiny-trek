/** Clementine's cocoon: wound silk, a leaf folded round it, and the end of her scarf sticking out. */
import * as THREE from 'three';
import { Bag, grid, paintedTwoSided, place, tube } from './kit';

/** About 1.35 tall at size 1, centred on its middle. */
export function makeCocoon(size = 1): THREE.Mesh {
  const bag = new Bag();
  const R = 0.36;
  bag.add(
    grid(
      36,
      28,
      (u, v, out) => {
        const a = v * Math.PI * 2;
        const body = Math.sin(Math.PI * Math.min(1, u * 0.97 + 0.015)) ** 0.42;
        // Threads wound round and round, crossing.
        const wind = Math.sin(u * 62 + a) * 0.5 + Math.sin(u * 44 - a * 2) * 0.5;
        const r = R * body * (1 - 0.12 * u) * (1 + wind * 0.045);
        out.set(Math.cos(a) * r, (u - 0.5) * 1.35, Math.sin(a) * r);
      },
      { flip: true },
    ),
    (p, n, c) => {
      const a = Math.atan2(p.z, p.x);
      const u = p.y / 1.35 + 0.5;
      const wind = Math.sin(u * 62 + a) * 0.5 + Math.sin(u * 44 - a * 2) * 0.5;
      c.set('#f1e3c0').multiplyScalar(0.84 + wind * 0.12 + n.y * 0.06);
    },
  );
  // A leaf tucked round the bottom.
  bag.add(
    grid(
      10,
      20,
      (u, v, out) => {
        const a = (v * 1.5 - 0.2) * Math.PI;
        const edge = 0.3 + 0.3 * Math.sin(v * Math.PI) ** 0.8 + 0.03 * Math.sin(v * 40);
        const y = u * edge;
        const r =
          R * Math.sin(Math.PI * Math.min(0.5, 0.06 + y * 0.8)) ** 0.6 + 0.03 + u * u * 0.07;
        out.set(Math.cos(a) * r, y - 0.69, Math.sin(a) * r);
      },
      { closed: false, flip: true },
    ),
    (p, _n, c) => {
      const a = Math.atan2(p.z, p.x);
      c.set(Math.abs(Math.sin(a * 5)) < 0.14 ? '#d3e396' : '#8fb84e').multiplyScalar(
        0.85 + (p.y + 0.69) * 0.4,
      );
    },
  );
  // Her orange scarf, wound in.
  bag.add(
    new THREE.TorusGeometry(R * 0.93, 0.045, 7, 24),
    (p, _n, c) => void c.set(Math.sin(Math.atan2(p.y, p.x) * 18) > 0 ? '#e0662c' : '#c4501f'),
    place([0, 0.2, 0], [Math.PI / 2 + 0.12, 0, 0]),
  );
  bag.add(
    new THREE.BoxGeometry(0.11, 0.3, 0.035),
    '#d85a25',
    place([0.12, 0.05, R * 0.98], [0.06, 0.3, 0.12]),
  );
  // Silk stalk.
  bag.add(
    tube(
      [
        [0, 0.6, 0],
        [0.02, 0.72, 0.01],
        [-0.02, 0.8, 0.03],
      ],
      0.03,
      { segs: 5, radial: 5 },
    ),
    '#e6d5ac',
  );
  bag.add(new THREE.SphereGeometry(0.06, 8, 6), '#e6d5ac', place([0, 0.65, 0]));
  const mesh = bag.mesh(paintedTwoSided, 'cocoon');
  mesh.geometry.scale(size, size, size);
  return mesh;
}

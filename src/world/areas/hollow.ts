/**
 * The two dark places: the root hollow beside the pebble path (an old mossy stump she can walk
 * into, with roots, crystals and glowing toadstools inside) and the tipped-over flowerpot.
 * Also the pots themselves. Visual only; walls and pots are colliders in graybox.ts.
 */
import * as THREE from 'three';
import { fbm3, mulberry32, valueNoise3 } from '../../render/noise';
import { surface } from '../../render/surfaces';
import type { TextureLibrary } from '../../render/textures';
import { heightAt, PLATEAU, POTS, RAMPS, ROOT_HOLLOW, SPOOLS, TUNNEL_POT } from '../layout';
import { createPotGeometry, POT_PROFILE_HEIGHT, POT_PROFILE_RADIUS } from '../pot';
import { Bag, board, grid, move, painted, place, tube, type V3 } from '../props/kit';
import { getRockMaterial, rockGeometry } from '../props/rocks';

const TAU = Math.PI * 2;

/** Roots sprawling from the stump: solid, so they have colliders too. */
export function stumpRoots(): THREE.BufferGeometry[] {
  const { x, z } = ROOT_HOLLOW;
  const g = heightAt(x, z);
  const root = (points: [number, number, number][], r: number, seed: number) =>
    tube(
      points.map(([dx, dy, dz]) => [x + dx, g + dy, z + dz] as V3),
      (t) => r * (1 - t * 0.75),
      { segs: 14, radial: 9, knobbly: 0.35, seed },
    );
  return [
    root(
      [
        [3.4, 2.2, 3.4],
        [5.2, 1.1, 5.2],
        [7, 0.35, 6],
        [9.5, -0.5, 7.4],
      ],
      0.95,
      1,
    ),
    root(
      [
        [3.4, 2.2, -3.4],
        [5, 1.2, -5.4],
        [6.6, 0.3, -6.8],
        [8.6, -0.5, -7],
      ],
      0.9,
      2,
    ),
    root(
      [
        [-2, 2.4, 3.6],
        [-2.8, 1.2, 6],
        [-4.6, 0.4, 7.8],
        [-5.4, -0.6, 10],
      ],
      1,
      3,
    ),
    root(
      [
        [-2, 2.4, -3.6],
        [-2.4, 1.1, -5.8],
        [-1.2, 0.3, -8],
        [-1.8, -0.6, -10.2],
      ],
      1,
      4,
    ),
    root(
      [
        [-4.6, 2, 0.6],
        [-7.2, 1.1, 1.4],
        [-9.4, 0.3, 0.6],
        [-12, -0.6, 1.6],
      ],
      1.15,
      5,
    ),
  ];
}

export function createHollow(textures: TextureLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'hollow';
  const bark = new Bag();
  const paint = new Bag();
  const glow = new Bag();
  const stones: THREE.Matrix4[] = [];
  const { x, z } = ROOT_HOLLOW;
  const g = heightAt(x, z);

  // One skin: over the outside of the stump, round the mouth, and back along the inside.
  const path: [number, number, number][] = [
    // x from the centre, half width, height
    [-7, 1, 0.5],
    [-6.5, 3.2, 2.8],
    [-5.2, 4.2, 4.6],
    [-2.5, 4.7, 5.5],
    [1, 4.6, 5.4],
    [3.6, 4.3, 5],
    [4.9, 3.9, 4.6],
    [5.35, 3.4, 4.1],
    [5.3, 2.95, 3.6],
    [4.8, 2.75, 3.3],
    [3, 2.65, 3.15],
    [0, 2.65, 3.1],
    [-3, 2.65, 3.1],
    [-4.3, 2.6, 3],
    [-4.75, 2.1, 2.4],
    [-4.85, 0.05, 0.6],
  ];
  const at = (u: number, k: 0 | 1 | 2) => {
    const f = u * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(f));
    return path[i][k] + (path[i + 1][k] - path[i][k]) * (f - i);
  };
  const turn = 8.5 / (path.length - 1);
  const shell = grid(
    46,
    40,
    (u, v, out) => {
      const a = v * Math.PI;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const inside = u > turn;
      // Rather square inside, so the walls meet the colliders; rounder outside.
      const p = inside ? 0.5 : 0.72;
      const w = at(u, 1);
      const h = at(u, 2);
      const px = at(u, 0);
      const n = fbm3(px * 0.35 + (inside ? 30 : 0), c * 2.6, s * 2.6, 3, 6);
      const ridge = Math.sin(a * 15 + px * 0.5 + n * 5) * (inside ? 0.06 : 0.16);
      const k = 1 + (inside ? Math.max(0, n) * 0.12 : n * 0.2) + ridge / Math.max(w, 1);
      out.set(
        x + px + (inside ? 0 : n * 0.5),
        g - 0.5 + Math.abs(s) ** p * (h * k + 0.5),
        z - Math.sign(c) * Math.abs(c) ** p * w * k,
      );
    },
    { closed: false, uv: [4, 7] },
  );
  bark.add(shell, (p, _n, c) => {
    const inside = Math.abs(p.z - z) < 3.2 && p.y < g + 3.9 && p.x < x + 5;
    const n = fbm3(p.x * 0.8, p.y * 0.8, p.z * 0.8, 3, 15);
    c.set(inside ? '#6d4c36' : '#7b5b40').multiplyScalar(0.9 + n * 0.5);
    if (inside) c.multiplyScalar(1 - 0.35 * THREE.MathUtils.smoothstep(x - p.x, -3, 4));
  });
  for (const r of stumpRoots()) bark.add(r, '#80603f');

  // Rootlets hanging from the ceiling and creeping down the walls.
  const rand = mulberry32(81);
  for (let i = 0; i < 18; i++) {
    const px = x + 4 - rand() * 8;
    const side = rand() * 2 - 1;
    const pz = z + side * 2.35;
    const top = g + 3.15 - Math.abs(side) ** 6 * 0.6;
    const len = 0.35 + rand() * 0.75 + Math.abs(side) ** 4 * 1.1;
    const sway = (rand() - 0.5) * 0.5;
    bark.add(
      tube(
        [
          [px, top + 0.15, pz],
          [px + sway * 0.4, top - len * 0.5, pz + sway * 0.3],
          [px + sway, top - len, pz - sway * 0.2],
        ],
        (t) => 0.055 * (1 - t * 0.85),
        { segs: 6, radial: 5, knobbly: 0.4, seed: i },
      ),
      '#9a7650',
    );
  }
  // Two big roots arching along the walls, like ribs.
  for (const px of [-2.6, 0.6, 3.4]) {
    const rib: V3[] = [];
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * Math.PI;
      rib.push([
        x + px + Math.sin(k * 1.3 + px) * 0.22,
        g - 0.2 + Math.abs(Math.sin(a)) ** 0.5 * 3.28,
        z - Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5 * 2.62,
      ]);
    }
    bark.add(tube(rib, 0.2, { segs: 24, radial: 8, knobbly: 0.5, seed: px * 9 }), '#8a6846');
  }

  // Pebbles along the walls, crystals at the back, glowing toadstools.
  for (let i = 0; i < 34; i++) {
    const s = rand() < 0.5 ? -1 : 1;
    const px = x + 4.6 - rand() * 9;
    const size = 0.1 + rand() * 0.22;
    const pz = z + s * (2.45 - rand() * 0.35);
    stones.push(place([px, heightAt(px, pz), pz], [0, rand() * 6, 0], [size * 1.2, size, size]));
  }
  crystals(glow, paint, [x - 4.1, g, z + 0.2], 5, 21, '#f29a2e');
  crystals(glow, paint, [x - 3.6, g, z - 1.9], 3, 22, '#8358e8');
  for (const [dx, s, n] of [
    [-3.2, 1, 4],
    [-0.8, -1, 4],
    [1.9, 1, 3],
    [3.9, -1, 3],
  ]) {
    glowCaps(glow, paint, [x + dx, g, z + s * 2.2], n, 33 + dx * 2);
  }

  tunnelInside(bark, paint, glow, stones);

  const clay = new Bag();
  const tipped = new Bag();
  const wood = new Bag();
  const moss = new Bag();
  pots(clay, tipped, moss);
  climb(wood, paint);

  const pebbles = new THREE.InstancedMesh(
    rockGeometry({ seed: 12, moss: 0.35, detail: 2 }),
    getRockMaterial(),
    stones.length,
  );
  stones.forEach((m, i) => pebbles.setMatrixAt(i, m));
  pebbles.name = 'hollow-pebbles';
  pebbles.receiveShadow = true;
  pebbles.computeBoundingSphere();

  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  // Glows in its own colours.
  glowMat.emissive.set('#ffffff');
  glowMat.emissiveIntensity = 0.32;
  glowMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;',
    );
  };
  group.add(
    bark.mesh(
      surface(textures, 'bark', { moss: 1, roughness: 0.92, bump: 1.3, side: THREE.DoubleSide }),
      'hollow-bark',
    ),
    paint.mesh(painted, 'hollow-paint', false),
    glow.mesh(glowMat, 'hollow-glow', false),
    clay.mesh(surface(textures, 'terracotta', { moss: 0.55, roughness: 0.9 }), 'pots'),
    tipped.mesh(surface(textures, 'terracotta', { roughness: 0.9 }), 'tipped-pot'),
    wood.mesh(surface(textures, 'wood_planks', { roughness: 0.75 }), 'climb'),
    moss.mesh(mossMaterial(), 'pot-moss', false),
    pebbles,
  );
  return group;
}

function crystals(glow: Bag, paint: Bag, at: V3, n: number, seed: number, color: string): void {
  const rand = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const r = 0.1 + rand() * 0.13;
    const h = 0.4 + rand() * 0.75;
    const a = (i / n) * TAU + rand();
    const d = i === 0 ? 0 : 0.2 + rand() * 0.25;
    const shaft = new THREE.CylinderGeometry(r, r * 0.8, h, 6).toNonIndexed();
    shaft.translate(0, h / 2, 0);
    shaft.computeVertexNormals();
    const tip = new THREE.ConeGeometry(r, r * 2, 6).toNonIndexed();
    tip.translate(0, h + r, 0);
    tip.computeVertexNormals();
    const m = place(
      [at[0] + Math.cos(a) * d, at[1] - 0.05, at[2] + Math.sin(a) * d],
      [Math.sin(a) * d * 0.9, 0, -Math.cos(a) * d * 0.9],
      1,
      'XYZ',
    );
    const base = new THREE.Color(color);
    const shade: (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => void = (p, nn, c) =>
      void c.copy(base).multiplyScalar(0.35 + 0.6 * (p.y / (h + r * 2)) + nn.x * 0.12);
    glow.add(shaft, shade, m);
    glow.add(tip, shade, m);
  }
  paint.add(
    new THREE.SphereGeometry(0.5, 10, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.22, 1),
    '#5b4a3a',
    move(at[0], at[1] - 0.03, at[2]),
  );
}

/** A huddle of little toadstools that glow blue-green. */
function glowCaps(glow: Bag, paint: Bag, at: V3, n: number, seed: number): void {
  const rand = mulberry32(Math.round(seed * 10));
  for (let i = 0; i < n; i++) {
    const h = 0.22 + rand() * 0.35;
    const r = 0.1 + rand() * 0.1;
    const px = at[0] + (rand() - 0.5) * 0.8;
    const pz = at[2] + (rand() - 0.5) * 0.35;
    paint.add(
      new THREE.CylinderGeometry(r * 0.22, r * 0.32, h, 6),
      '#d8ead9',
      move(px, at[1] + h / 2, pz),
    );
    glow.add(
      new THREE.SphereGeometry(r, 12, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.85, 1),
      (p, _n, c) => void c.set('#2fae9a').lerp(new THREE.Color('#b8fff0'), p.y / r),
      move(px, at[1] + h - r * 0.1, pz),
    );
    glow.add(
      new THREE.CircleGeometry(r * 0.95, 12),
      '#7fe8d2',
      place([px, at[1] + h - r * 0.1, pz], [Math.PI / 2, 0, 0]),
    );
  }
}

// ───────────────────────────── pots ─────────────────────────────

/** Clay with pressed rings, a paler rim and stains creeping up from the bottom. */
const clayPaint =
  (height: number, seed: number) =>
  (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color): void => {
    const t = p.y / height;
    const n = fbm3(p.x * 0.5, p.y * 0.5, p.z * 0.5, 3, seed);
    c.set('#c8714a').lerp(new THREE.Color('#e0a27c'), Math.max(0, n) * 0.7);
    c.multiplyScalar(0.8 + 0.22 * Math.min(1, t * 2.2));
    if (t > 0.79 && t < 0.82) c.multiplyScalar(0.72);
  };

function potUVs(g: THREE.BufferGeometry, radius: number, height: number): THREE.BufferGeometry {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * Math.max(2, Math.round(radius * 0.9)), uv.getY(i) * height * 0.3);
  }
  return g;
}

function pots(clay: Bag, tipped: Bag, moss: Bag): void {
  POTS.forEach((p, i) => {
    const g = potUVs(createPotGeometry(p.radius, p.height, 48), p.radius, p.height);
    clay.add(g, clayPaint(p.height, i + 3), move(p.x, p.base, p.z));
    // Moss: level with the rim where she walks, spilling over the side in places.
    const inner = p.radius * (0.965 / POT_PROFILE_RADIUS);
    const rim = p.radius * 1.015;
    const top = p.base + p.height;
    moss.add(
      grid(9, 64, (u, v, out) => {
        const a = v * TAU;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const spill = Math.max(0, fbm3(c * 1.7, i * 4, s * 1.7, 3, 60 + i) + 0.12);
        const drip = spill > 0 ? Math.min(p.height * 0.5, 0.3 + spill * 3.2) : 0;
        if (u <= 0.56) {
          const r = (u / 0.56) * inner;
          const y = top - 0.07 + valueNoise3(p.x + c * r * 1.2, 0, p.z + s * r * 1.2, 5) * 0.08;
          out.set(p.x + c * r, y, p.z + s * r);
          return;
        }
        if (!drip) {
          // Nothing hanging here: tuck under the edge.
          out.set(p.x + c * inner, top - 0.1, p.z + s * inner);
          return;
        }
        const t = (u - 0.56) / 0.44;
        const r = t < 0.5 ? inner + (rim + 0.1 - inner) * (t * 2) : rim + 0.12 - (t - 0.5) * 0.14;
        const y = t < 0.5 ? top + 0.05 * Math.sin(t * TAU) : top - drip * ((t - 0.5) * 2) ** 1.2;
        out.set(p.x + c * r, y, p.z + s * r);
      }),
      (q, n, c) => {
        const k = valueNoise3(q.x * 2.6, q.y * 2.6, q.z * 2.6, 9);
        c.set('#4d6420').lerp(new THREE.Color('#93a548'), k * 0.75 + n.y * 0.15);
      },
    );
  });
  // The tipped pot.
  const { x, z, radius, length } = TUNNEL_POT;
  const g = potUVs(createPotGeometry(radius, length, 48), radius, length);
  tipped.add(
    g,
    (p, n, c) => {
      clayPaint(length, 8)(p, n, c);
      // Earthy and dark towards the bottom of the inside.
      const inner =
        Math.hypot(p.x, p.z) < radius * (0.97 / POT_PROFILE_RADIUS) * ((p.y / length) * 0.1 + 0.9);
      if (inner && p.y < length * 0.97 && p.y > length * (0.15 / POT_PROFILE_HEIGHT)) {
        c.multiplyScalar(0.45 + 0.5 * (p.y / length));
      }
    },
    new THREE.Matrix4()
      .makeTranslation(x - length / 2, PLATEAU.height + radius - 0.4, z)
      .multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)),
  );
}

/** The way up the pots: a lolly-stick ramp and two cotton reels. */
function climb(wood: Bag, paint: Bag): void {
  for (const [a, b] of RAMPS) {
    const run = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const len = Math.hypot(run, b[1] - a[1]) + 0.4;
    const rot = new THREE.Euler(
      -Math.atan2(b[1] - a[1], run),
      Math.atan2(b[0] - a[0], b[2] - a[2]),
      0,
      'YXZ',
    );
    const up = new THREE.Vector3(0, 1, 0).applyEuler(rot);
    const at = new THREE.Vector3(...a)
      .add(new THREE.Vector3(...b))
      .multiplyScalar(0.5)
      .addScaledVector(up, -0.15);
    const m = new THREE.Matrix4().compose(
      at,
      new THREE.Quaternion().setFromEuler(rot),
      new THREE.Vector3(1, 1, 1),
    );
    wood.add(board(3, 0.3, len, 'z', 3), '#ecd2a0', m);
    // Rounded ends, and crossbars so little boots don't slip.
    for (const s of [-1, 1]) {
      wood.add(
        new THREE.CylinderGeometry(
          1.5,
          1.5,
          0.3,
          24,
          1,
          false,
          s > 0 ? -Math.PI / 2 : Math.PI / 2,
          Math.PI,
        ),
        '#e6ca96',
        m.clone().multiply(move(0, 0, (s * len) / 2)),
      );
    }
    for (let d = -len / 2 + 1.2; d < len / 2 - 0.6; d += 1.9) {
      wood.add(
        board(2.3, 0.07, 0.22, 'x', d + 20),
        '#b98a55',
        m.clone().multiply(move(0, 0.17, d)),
      );
    }
  }
  SPOOLS.forEach((s, i) => {
    const thread = ['#d9564a', '#4f8fa8'][i % 2];
    for (const y of [0.11, s.height - 0.11]) {
      wood.add(
        new THREE.CylinderGeometry(s.radius * 1.25, s.radius * 1.25, 0.22, 28),
        '#dcb885',
        move(s.x, s.base + y, s.z),
      );
    }
    paint.add(
      grid(
        44,
        24,
        (u, v, out) => {
          const a = v * TAU;
          const y = 0.2 + u * (s.height - 0.4);
          const r = s.radius * (0.96 + 0.08 * Math.sin(u * Math.PI)) + Math.sin(u * 66 + a) * 0.025;
          out.set(Math.cos(a) * r, y, Math.sin(a) * r);
        },
        { flip: true },
      ),
      (p, _n, c) => {
        const u = (p.y - 0.2) / (s.height - 0.4);
        c.set(thread).multiplyScalar(0.86 + 0.2 * Math.sin(u * 66 + Math.atan2(p.z, p.x)));
      },
      move(s.x, s.base, s.z),
    );
  });
}

/** Earth, roots, crystals and glowing caps in the tipped pot. */
function tunnelInside(bark: Bag, paint: Bag, glow: Bag, stones: THREE.Matrix4[]): void {
  const { x, z, radius, length } = TUNNEL_POT;
  const floor = PLATEAU.height;
  const axis = floor + radius - 0.4;
  const k = radius / POT_PROFILE_RADIUS;
  /** Inside radius at px (towards the mouth it widens). */
  const inside = (px: number) => k * (0.88 + 0.08 * ((px - (x - length / 2)) / length));
  const rand = mulberry32(707);
  // A spill of potting soil lying along the bottom.
  paint.add(
    grid(
      14,
      16,
      (u, v, out) => {
        const px = x - length / 2 + 1.5 + u * (length + 0.3);
        const w =
          2.1 * (1 - 0.75 * u ** 5) * (0.86 + 0.28 * valueNoise3(px * 0.9, v > 0.5 ? 9 : 0, 0, 2));
        const dz = (v * 2 - 1) * w;
        // Just proud of the pot's curve; she stands on the clay beneath it.
        const under = axis - Math.sqrt(Math.max(0, inside(px) ** 2 - dz * dz));
        const n = valueNoise3(px * 1.6, 0, dz * 1.6, 3);
        out.set(px, under + 0.03 + (1 - Math.abs(v * 2 - 1) ** 3) * n * 0.12, z + dz);
      },
      { closed: false },
    ),
    (p, _n, c) =>
      void c.set('#6a4a30').multiplyScalar(0.7 + valueNoise3(p.x * 7, p.y * 7, p.z * 7, 4) * 0.8),
  );
  for (let i = 0; i < 26; i++) {
    const px = x - length / 2 + 2 + rand() * (length - 1.6);
    const s = rand() < 0.5 ? -1 : 1;
    const dz = s * (1.5 + rand() * 1);
    const size = 0.08 + rand() * 0.2;
    stones.push(
      place(
        [px, axis - Math.sqrt(inside(px) ** 2 - dz * dz), z + dz],
        [0, rand() * 6, 0],
        [size * 1.2, size, size],
      ),
    );
  }
  // Roots from the plant that lived here, clinging to the roof.
  for (let i = 0; i < 9; i++) {
    const a0 = Math.PI * (0.18 + 0.64 * rand());
    const pts: V3[] = [];
    const start = x - length / 2 + 1.6 + rand() * 1.5;
    for (let j = 0; j <= 5; j++) {
      const px = start + j * (0.7 + rand() * 0.5);
      const a = a0 + Math.sin(j * 1.1 + i) * 0.16;
      const r = inside(px) - 0.06;
      pts.push([px, axis + Math.sin(a) * r, z + Math.cos(a) * r]);
    }
    const [lx, ly, lz] = pts[5];
    pts.push([lx + 0.2, ly - 0.5 - rand() * 0.5, lz]);
    bark.add(
      tube(pts, (t) => 0.13 * (1 - t * 0.85), { segs: 20, radial: 6, knobbly: 0.5, seed: 90 + i }),
      '#b08a5e',
    );
  }
  const ground = (px: number, dz: number) => axis - Math.sqrt(inside(px) ** 2 - dz * dz);
  const spot = (px: number, dz: number): V3 => [px, ground(px, dz), z + dz];
  const back = x - length / 2;
  crystals(glow, paint, spot(back + 2, -2.1), 4, 51, '#3f9be8');
  crystals(glow, paint, spot(back + 4.6, 2.3), 3, 52, '#f29a2e');
  glowCaps(glow, paint, spot(back + 3.6, -2.2), 4, 61);
  glowCaps(glow, paint, spot(back + 6.6, -2.2), 3, 62);
  glowCaps(glow, paint, spot(back + 7.6, 2.2), 3, 63);
}

function mossMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
}

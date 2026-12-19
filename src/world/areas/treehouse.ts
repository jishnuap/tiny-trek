/**
 * The treehouse (concept_02): a plank cabin with a leaf-shingled gable roof, button windows and
 * a match for a chimney, on a porch with matchstick railings, among the mossy roots of the big
 * tree. Visual only: the walls, deck, stairs and roots she touches are colliders in graybox.ts.
 */
import * as THREE from 'three';
import { fbm3, mulberry32 } from '../../render/noise';
import { surface } from '../../render/surfaces';
import type { TextureLibrary } from '../../render/textures';
import { CABIN, heightAt, PORCH, STAIRS, TREE } from '../layout';
import { Bag, board, grid, log, move, painted, place, tube, type V3 } from '../props/kit';
import { addMushroom } from '../props/mushrooms';
import { leafGrid } from '../props/plants';

const T = PORCH.top;
const CX = (CABIN.xMin + CABIN.xMax) / 2;
const FRONT = CABIN.zMax;
const TAU = Math.PI * 2;

const WOODS = ['#b98f5e', '#a97c4e', '#c7a06d', '#9c7347', '#b58a5f', '#8f6a48'];
const LOG = '#7a5738';
const MATCH = '#ecd3a0';
const MATCH_RED = '#cf3b35';

/** Shared with the rest of the garden, so dusk can turn them up. */
export interface GlowMaterials {
  fairy: THREE.MeshStandardMaterial;
  window: THREE.MeshStandardMaterial;
}

/** Where the big roots run (also the colliders: sloping boxes). */
export const ROOTS = [0.25, 1.1, 2.0, 2.7, 3.6].map((a) => {
  const length = 26;
  const d = TREE.radius + length / 2 - 6;
  return {
    center: [TREE.x + Math.cos(a) * d, 1.2, TREE.z + Math.sin(a) * d] as V3,
    size: [5, 4, length] as V3,
    rotation: new THREE.Euler(0.14, Math.atan2(Math.cos(a), Math.sin(a)), 0, 'YXZ'),
  };
});

export function createTreehouse(textures: TextureLibrary, glow: GlowMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'treehouse';
  const wood = new Bag();
  const bark = new Bag();
  const paint = new Bag();
  const bulbs = new Bag();
  const panes = new Bag();

  tree(bark);
  porch(wood, bark, paint);
  cabin(wood, bark, paint, panes);
  stairs(wood, bark);
  fairyLights(paint, bulbs);
  clutter(paint);

  group.add(
    wood.mesh(surface(textures, 'wood_planks', { roughness: 0.8 }), 'treehouse-wood'),
    bark.mesh(surface(textures, 'bark', { moss: 1, roughness: 0.92, bump: 1.4 }), 'treehouse-bark'),
    paint.mesh(painted, 'treehouse-paint', false),
    bulbs.mesh(glow.fairy, 'fairy-lights', false),
    panes.mesh(glow.window, 'windows', false),
    shingles(),
    canopy(),
  );
  return group;
}

// ───────────────────────────── the tree ─────────────────────────────

function tree(bark: Bag): void {
  const { x, z, radius: R, height } = TREE;
  // Trunk: deep vertical folds, flaring into the ground.
  bark.add(
    grid(
      34,
      96,
      (u, v, out) => {
        const a = v * TAU;
        const y = -2 + u ** 1.6 * height;
        const fold =
          Math.sin(a * 9 + fbm3(Math.cos(a), y * 0.03, Math.sin(a), 2, 3) * 5) * 0.55 +
          fbm3(Math.cos(a) * 5, y * 0.05, Math.sin(a) * 5, 3, 8) * 1.5;
        const flare = 3.2 * Math.exp(-Math.max(0, y) / 5);
        // Never forward of the collider where the cabin stands.
        const r = R - 0.9 + fold + flare + (y > 60 ? ((y - 60) / 30) ** 2 * 5 : 0);
        out.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      },
      { flip: true, uv: [14, 8] },
    ),
    (p, _n, c) => {
      const a = Math.atan2(p.z - z, p.x - x);
      const n = fbm3(Math.cos(a) * 4, p.y * 0.06, Math.sin(a) * 4, 3, 12);
      c.set('#7b5a42').multiplyScalar(0.95 + n * 0.45);
      // Darker in the folds and where it meets the ground.
      const r = Math.hypot(p.x - x, p.z - z);
      c.multiplyScalar(0.72 + 0.28 * THREE.MathUtils.smoothstep(r, R - 2, R + 0.4));
    },
  );

  ROOTS.forEach((r, i) => {
    const [w, h, len] = r.size;
    const half = len / 2;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...r.center),
      new THREE.Quaternion().setFromEuler(r.rotation),
      new THREE.Vector3(1, 1, 1),
    );
    bark.add(
      grid(
        22,
        18,
        (u, v, out) => {
          const a = v * TAU;
          const s = -half - 2 + u * (len + 7);
          // The last bit dives into the ground.
          const end = Math.max(0, (s - half) / 5);
          const k = Math.sqrt(Math.max(0.01, 1 - end * end));
          const c = Math.cos(a);
          const sn = Math.sin(a);
          // Between a box and a circle: rounded, with the same flat-ish top.
          const ex = Math.sign(c) * Math.abs(c) ** 0.75 * (w / 2 + 0.15);
          const ey = Math.sign(sn) * Math.abs(sn) ** 0.75 * (h / 2 + 0.05);
          const n = fbm3(c * 1.5, s * 0.16, sn * 1.5, 3, 30 + i);
          const bend = Math.sin(s * 0.16 + i * 2) * 0.35;
          out.set(ex * (k * (1 + n * 0.2)) + bend, ey * k * (1 + n * 0.1) - end * end * 1.4, s);
        },
        { uv: [3, 5] },
      ),
      (p, n, c) =>
        void c
          .set('#80603f')
          .multiplyScalar(0.8 + n.y * 0.22 + fbm3(p.x * 0.5, p.y * 0.5, p.z * 0.3, 2, 4) * 0.25),
      m,
    );
  });
}

/** Clumps of leaves high overhead. */
function canopy(): THREE.Mesh {
  const bag = new Bag();
  const clumps: [number, number, number, number][] = [
    [0, 95, 0, 45],
    [-30, 85, 20, 30],
    [35, 88, 10, 32],
    [5, 82, 40, 28],
    [22, 79, 30, 20],
    [-18, 78, 42, 17],
  ];
  clumps.forEach(([dx, dy, dz, r], i) => {
    const g = grid(16, 24, (u, v, out) => {
      const a = v * TAU;
      const b = u * Math.PI;
      out.set(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b));
      const n = fbm3(out.x * 2.6, out.y * 2.6, out.z * 2.6, 3, 50 + i);
      out.multiplyScalar(r * (1 + n * 0.42)).setY(out.y * 0.72);
    });
    bag.add(
      g,
      (p, n, c) => {
        const k = fbm3(p.x * 0.22, p.y * 0.22, p.z * 0.22, 2, 9);
        c.set('#55702f').lerp(new THREE.Color('#a3b454'), 0.35 + k * 0.5 + n.y * 0.3);
      },
      move(TREE.x + dx, dy, TREE.z + dz),
    );
  });
  const mesh = bag.mesh(painted, 'canopy', false);
  mesh.receiveShadow = false;
  return mesh;
}

// ───────────────────────────── porch ─────────────────────────────

/** A match standing up, its head on top. */
function match(wood: Bag, paint: Bag, x: number, z: number, y: number, h: number, w = 0.2): void {
  wood.add(board(w, h, w, 'y', x * 3 + z), MATCH, move(x, y + h / 2, z));
  const head = new THREE.SphereGeometry(w * 0.82, 8, 6).scale(1, 1.45, 1);
  paint.add(head, MATCH_RED, move(x, y + h + w * 0.55, z));
}

/** Twine wound round a post. */
function binding(paint: Bag, x: number, y: number, z: number, r: number, turns = 3): void {
  for (let i = 0; i < turns; i++) {
    paint.add(
      new THREE.TorusGeometry(r, 0.045, 4, 9),
      '#c9a26a',
      place([x, y + i * 0.085, z], [Math.PI / 2 + 0.08, i * 0.8, 0]),
    );
  }
}

function porch(wood: Bag, bark: Bag, paint: Bag): void {
  const rand = mulberry32(61);
  const { xMin, xMax, zMin, zMax } = PORCH;
  const w = xMax - xMin;
  const d = zMax - zMin;
  // Deck boards, front to back, tops level with the collider.
  const boards = 15;
  const bw = w / boards;
  for (let i = 0; i < boards; i++) {
    const over = 0.12 + rand() * 0.22;
    wood.add(
      board(bw - 0.07, 0.24, d + over, 'z', rand() * 10),
      new THREE.Color(WOODS[i % WOODS.length]).multiplyScalar(0.86 + rand() * 0.2).getStyle(),
      move(xMin + (i + 0.5) * bw, T - 0.12 - rand() * 0.015, zMin + (d + over) / 2),
    );
  }
  // Shadowy boarding set back under the deck, behind stout posts and braces.
  const under = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 1.1);
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      wood.add(
        board(len / n - 0.05, T + 0.6, 0.14, 'y', rand() * 10),
        new THREE.Color('#6d4f35').multiplyScalar(0.62 + rand() * 0.3).getStyle(),
        place([x0 + (x1 - x0) * t, T / 2 - 0.55, z0 + (z1 - z0) * t], [0, yaw, 0]),
      );
    }
  };
  const k = 0.5;
  under(xMin + k, zMax - k, xMax - k, zMax - k);
  under(xMin + k, zMin, xMin + k, zMax - k);
  under(xMax - k, zMin, xMax - k, zMax - k);
  // Beams round the deck's edge.
  const beamY = T - 0.48;
  bark.add(log([xMin - 0.3, beamY, zMax - 0.12], [xMax + 0.3, beamY, zMax - 0.12], 0.26), LOG);
  for (const x of [xMin + 0.12, xMax - 0.12]) {
    bark.add(log([x, beamY, zMin], [x, beamY, zMax + 0.35], 0.26), LOG);
    paint.add(new THREE.CircleGeometry(0.25, 14), '#d9b47c', move(x, beamY, zMax + 0.36));
  }
  const post = (x: number, z: number) => {
    const g = heightAt(x, z) - 0.4;
    bark.add(
      tube(
        [
          [x, g, z],
          [x + 0.06, T / 2, z],
          [x, T - 0.3, z],
        ],
        0.36,
        { radial: 9, knobbly: 0.16, seed: x + z },
      ),
      LOG,
    );
    binding(paint, x, T - 1, z, 0.4);
  };
  for (const x of [xMin + 0.2, xMin + 5.6, xMax - 5.6, xMax - 0.2]) post(x, zMax - 0.2);
  for (const x of [xMin + 0.2, xMax - 0.2]) post(x, zMin + 7);
  const brace = (a: V3, b: V3) => bark.add(log(a, b, 0.17, 7), '#87633f');
  for (const s of [-1, 1]) {
    brace([CX + s * 7.6, 3.6, zMax - 0.2], [CX + s * 5.2, T - 0.5, zMax - 0.2]);
    brace([CX + s * 2.6, 4.2, zMax - 0.2], [CX + s * 4.6, T - 0.5, zMax - 0.2]);
    brace([CX + s * 7.8, 3.4, zMin + 7], [CX + s * 7.8, T - 0.5, zMin + 10]);
    brace([CX + s * 7.8, 3.4, zMax - 0.2], [CX + s * 7.8, T - 0.5, zMax - 3.4]);
  }
  // Matchstick railings.
  const rail = (x0: number, z0: number, x1: number, z1: number, posts: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 'x' : 'z';
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      match(wood, paint, x, z, T, 1.12 + rand() * 0.1);
      binding(paint, x, T + 0.86, z, 0.17, 2);
    }
    for (const [y, r] of [
      [0.95, 0.15],
      [0.45, 0.12],
    ]) {
      wood.add(
        board(along === 'x' ? len + 0.5 : r, r, along === 'x' ? r : len + 0.5, along, rand() * 10),
        '#e3c48d',
        move((x0 + x1) / 2, T + y, (z0 + z1) / 2),
      );
    }
  };
  rail(xMin + 0.2, zMin + 0.6, xMin + 0.2, zMax - 0.2, 8);
  rail(xMax - 0.2, zMin + 0.6, xMax - 0.2, zMax - 0.2, 8);
  rail(xMin + 0.2, zMax - 0.2, xMin + 5.9, zMax - 0.2, 4);
  rail(xMax - 5.9, zMax - 0.2, xMax - 0.2, zMax - 0.2, 4);
  // Two crooked twigs at the front corners carry the lights and the party strings.
  for (const s of [-1, 1]) {
    const x = CX + s * 7.75;
    const z = zMax - 0.3;
    bark.add(
      tube(
        [
          [x, T - 0.2, z],
          [x + s * 0.12, T + 1.6, z],
          [x - s * 0.08, T + 3.2, z],
          [x, T + 4.5, z],
        ],
        (t) => 0.17 - t * 0.07,
        { radial: 7, knobbly: 0.3, seed: s + 5 },
      ),
      LOG,
    );
    bark.add(
      tube(
        [
          [x, T + 3.1, z],
          [x + s * 0.4, T + 3.5, z + 0.1],
          [x + s * 0.55, T + 3.95, z + 0.1],
        ],
        (t) => 0.07 - t * 0.04,
        { segs: 5, radial: 5 },
      ),
      LOG,
    );
  }
}

function stairs(wood: Bag, bark: Bag): void {
  const rand = mulberry32(17);
  const { x, zTop, count, rise, run, width } = STAIRS;
  for (let i = 0; i < count; i++) {
    const top = rise * (i + 1);
    const z = zTop + run * (count - 1 - i) + run / 2;
    // Curling slab of bark, level where she steps and turned up a little at the sides.
    const w = width + 0.35 + rand() * 0.25;
    const slab = board(w, 0.16, run + 0.2, 'x', rand() * 10);
    wood.add(
      slab,
      new THREE.Color('#8f6544').multiplyScalar(0.82 + rand() * 0.3).getStyle(),
      place([x + (rand() - 0.5) * 0.12, top - 0.08, z + 0.05], [0, (rand() - 0.5) * 0.06, 0]),
    );
    wood.add(
      board(width - 0.3, rise - 0.1, 0.1, 'x', rand() * 10),
      '#4c3522',
      move(x, top - rise / 2 - 0.1, z + run / 2 - 0.08),
    );
  }
  // Two roots for stringers.
  const zEnd = zTop + run * count;
  for (const s of [-1, 1]) {
    const sx = x + s * (width / 2 + 0.05);
    bark.add(
      tube(
        [
          [sx, T - 0.4, zTop - 0.3],
          [sx + s * 0.12, T / 2 - 0.1, (zTop + zEnd) / 2],
          [sx, 0.1, zEnd + 0.1],
          [sx + s * 0.5, -0.5, zEnd + 1.3],
        ],
        (t) => 0.3 + t * 0.12,
        { segs: 16, radial: 9, knobbly: 0.3, seed: 70 + s },
      ),
      LOG,
    );
    // Closes the gap under the steps.
    const side = new THREE.Shape([
      new THREE.Vector2(0, -0.6),
      new THREE.Vector2(0, T - 0.25),
      new THREE.Vector2(run * count, 0),
      new THREE.Vector2(run * count, -0.6),
    ]);
    const g = new THREE.ShapeGeometry(side);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.1, uv.getY(i) * 0.12);
    // Shape x runs along z (down the stairs); it must face outwards.
    g.rotateY(-Math.PI / 2);
    if (s > 0) flipFaces(g);
    wood.add(g, '#5d432c', move(x + s * (width / 2 - 0.1), 0, zTop));
  }
}

function flipFaces(g: THREE.BufferGeometry): void {
  const i = g.index!;
  for (let k = 0; k < i.count; k += 3) {
    const a = i.getX(k);
    i.setX(k, i.getX(k + 1));
    i.setX(k + 1, a);
  }
  g.computeVertexNormals();
}

// ───────────────────────────── cabin ─────────────────────────────

/** Roof: ridge height, half width and height of the eaves, front and back. */
const ROOF = {
  ridge: T + 9.9,
  eave: T + 5.3,
  half: 5.3,
  front: FRONT + 1.5,
  back: CABIN.zMin - 0.6,
};

function button(paint: Bag, at: V3, r: number, color: string, holes: number, thread: string): void {
  const pts = [
    [0, 0.08],
    [0.7, 0.08],
    [0.76, 0.16],
    [0.9, 0.2],
    [1, 0.12],
    [1, 0],
  ].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  const m = place(at, [Math.PI / 2, 0, 0]);
  paint.add(new THREE.LatheGeometry(pts.reverse(), 26), color, m);
  const spots: [number, number][] =
    holes === 4
      ? [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]
      : [
          [-1, 0],
          [1, 0],
        ];
  for (const [hx, hy] of spots) {
    paint.add(
      new THREE.CircleGeometry(r * 0.11, 10),
      '#3b2418',
      move(at[0] + hx * r * 0.22, at[1] + hy * r * 0.22, at[2] + r * 0.085),
    );
  }
  paint.add(
    new THREE.CapsuleGeometry(r * 0.05, r * 0.46, 3, 6),
    thread,
    place([at[0], at[1], at[2] + r * 0.11], [0, 0, holes === 4 ? 0.78 : Math.PI / 2]),
  );
  if (holes === 4) {
    paint.add(
      new THREE.CapsuleGeometry(r * 0.05, r * 0.46, 3, 6),
      thread,
      place([at[0], at[1], at[2] + r * 0.12], [0, 0, -0.78]),
    );
  }
}

/** Round window: glowing pane, a button-like rim and a cross. */
function roundWindow(paint: Bag, panes: Bag, m: THREE.Matrix4, r: number, rim: string): void {
  panes.add(new THREE.CircleGeometry(r, 26), '#ffffff', m.clone().multiply(move(0, 0, 0.03)));
  paint.add(
    new THREE.TorusGeometry(r * 1.06, r * 0.17, 8, 28),
    rim,
    m.clone().multiply(move(0, 0, 0.06)),
  );
  for (const a of [0, Math.PI / 2]) {
    paint.add(
      new THREE.BoxGeometry(r * 2, r * 0.13, 0.07),
      '#6b4a30',
      m.clone().multiply(place([0, 0, 0.07], [0, 0, a])),
    );
  }
}

function cabin(wood: Bag, bark: Bag, paint: Bag, panes: Bag): void {
  const rand = mulberry32(99);
  const { xMin, xMax, zMin, zMax, height } = CABIN;
  const w = xMax - xMin;
  const d = zMax - zMin;
  const cz = (zMin + zMax) / 2;
  const tone = () =>
    new THREE.Color(WOODS[Math.floor(rand() * WOODS.length)])
      .multiplyScalar(0.88 + rand() * 0.24)
      .getStyle();
  // Dark core behind the boards.
  wood.add(board(w - 0.1, height, d - 0.1, 'y', 3), '#4a3423', move(CX, T + height / 2, cz));
  // Walls: boards laid flat above, upright along the bottom.
  const lower = 1.5;
  const rows = 7;
  const rh = (height - lower) / rows;
  for (let i = 0; i < rows; i++) {
    const y = T + lower + (i + 0.5) * rh;
    const split = 0.25 + rand() * 0.5;
    for (const [from, to] of [
      [0, split],
      [split, 1],
    ]) {
      const len = (to - from) * w - 0.05;
      wood.add(
        board(len, rh - 0.05, 0.14, 'x', rand() * 10),
        tone(),
        move(xMin + ((from + to) / 2) * w, y, zMax - 0.02 + rand() * 0.05),
      );
      for (const s of [-1, 1]) {
        wood.add(
          board(0.14, rh - 0.05, (to - from) * d - 0.05, 'z', rand() * 10),
          tone(),
          move(CX + s * (w / 2 + rand() * 0.04), y, zMin + ((from + to) / 2) * d),
        );
      }
    }
  }
  const upright = 9;
  for (let i = 0; i < upright; i++) {
    const h = lower + rand() * 0.22;
    wood.add(
      board(w / upright - 0.05, h, 0.17, 'y', rand() * 10),
      tone(),
      move(xMin + ((i + 0.5) / upright) * w, T + h / 2, zMax + 0.02),
    );
    for (const s of [-1, 1]) {
      wood.add(
        board(0.17, h, d / upright - 0.05, 'y', rand() * 10),
        tone(),
        move(CX + s * (w / 2 + 0.03), T + h / 2, zMin + ((i + 0.5) / upright) * d),
      );
    }
  }
  // Gable: upright boards cut to the roof's slope.
  const slope = (ROOF.ridge - ROOF.eave) / ROOF.half;
  const gables = 11;
  for (let i = 0; i < gables; i++) {
    const x = -w / 2 + ((i + 0.5) / gables) * w;
    const h = ROOF.ridge - 0.3 - (T + height) - slope * Math.abs(x);
    if (h <= 0.1) continue;
    wood.add(
      board(w / gables - 0.04, h + 0.5, 0.14, 'y', rand() * 10),
      tone(),
      move(CX + x, T + height + (h - 0.5) / 2, zMax),
    );
  }
  // Log frame: corner posts with twine, a beam under the gable.
  for (const x of [xMin, xMax]) {
    for (const z of [zMin + 0.2, zMax + 0.02]) {
      bark.add(
        tube(
          [
            [x, T, z],
            [x + 0.03, T + 3, z],
            [x, T + height + 0.2, z],
          ],
          0.27,
          { radial: 9, knobbly: 0.12, seed: x * z },
        ),
        '#8a6544',
      );
    }
    binding(paint, x, T + 1.65, zMax + 0.02, 0.3);
    binding(paint, x, T + 4.9, zMax + 0.02, 0.3);
  }
  const by = T + height - 0.1;
  bark.add(
    log([xMin - 0.75, by, zMax + 0.16], [xMax + 0.75, by, zMax + 0.16], 0.27, 10),
    '#8a6544',
  );
  for (const s of [-1, 1]) {
    paint.add(
      new THREE.CylinderGeometry(0.275, 0.275, 0.04, 14),
      '#dcb880',
      place([CX + s * (w / 2 + 0.76), by, zMax + 0.16], [0, 0, Math.PI / 2]),
    );
  }

  // Door: rounded planks in a stout frame, a bottle cap and a paperclip handle.
  const dw = 1.05;
  const dh = 2.05;
  const arch = new THREE.Shape();
  arch.moveTo(-dw, 0);
  arch.lineTo(dw, 0);
  arch.lineTo(dw, dh);
  arch.absarc(0, dh, dw, 0, Math.PI, false);
  const door = new THREE.ExtrudeGeometry(arch, {
    depth: 0.12,
    bevelEnabled: false,
    curveSegments: 14,
  });
  const duv = door.getAttribute('uv');
  const dpos = door.getAttribute('position');
  for (let i = 0; i < duv.count; i++) duv.setXY(i, dpos.getY(i) * 0.1, dpos.getX(i) * 0.28);
  wood.add(door, '#9c4a35', move(CX, T, zMax + 0.09));
  const frame: V3[] = [];
  frame.push([CX - dw - 0.12, T, zMax + 0.2], [CX - dw - 0.12, T + dh * 0.5, zMax + 0.2]);
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI;
    frame.push([CX + Math.cos(a) * (dw + 0.12), T + dh + Math.sin(a) * (dw + 0.12), zMax + 0.2]);
  }
  frame.push([CX + dw + 0.12, T + dh * 0.5, zMax + 0.2], [CX + dw + 0.12, T, zMax + 0.2]);
  bark.add(tube(frame, 0.17, { segs: 30, radial: 7, knobbly: 0.12 }), '#8f6a45');
  const cap = new THREE.CylinderGeometry(0.62, 0.7, 0.14, 42);
  const cp = cap.getAttribute('position');
  for (let i = 0; i < cp.count; i++) {
    // Crinkled edge.
    if (cp.getY(i) < 0 && Math.hypot(cp.getX(i), cp.getZ(i)) > 0.5) {
      const k = i % 2 ? 1 : 0.92;
      cp.setX(i, cp.getX(i) * k);
      cp.setZ(i, cp.getZ(i) * k);
    }
  }
  cap.computeVertexNormals();
  paint.add(
    cap,
    (p, n, c) => void c.set(n.y > 0.5 && Math.hypot(p.x, p.z) < 0.6 ? '#e8e0cc' : '#c8453c'),
    place([CX, T + 2, zMax + 0.28], [Math.PI / 2, 0, 0]),
  );
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * TAU + Math.PI / 2;
    const r = i % 2 ? 0.17 : 0.38;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const star = new THREE.ShapeGeometry(new THREE.Shape(points));
  paint.add(star, '#e0a53a', move(CX, T + 2, zMax + 0.36));
  paint.add(
    tube(
      [
        [0, 0.28, 0],
        [0.12, 0.3, 0.06],
        [0.14, 0, 0.08],
        [0.02, -0.12, 0.06],
        [-0.05, 0.05, 0.05],
      ],
      0.03,
      { segs: 14, radial: 5 },
    ),
    '#c9d2d8',
    move(CX + 0.72, T + 1.15, zMax + 0.24),
  );
  wood.add(board(2.7, 0.08, 0.7, 'x', 4), '#8a6a3f', move(CX, T + 0.04, zMax + 0.5));

  // Windows: two round ones in front, one in each side wall, and a button in the gable.
  const front = (x: number, rim: string) =>
    roundWindow(paint, panes, move(CX + x, T + 3.6, zMax + 0.08), 0.72, rim);
  front(-2.6, '#4f7a86');
  front(2.6, '#c98a3a');
  for (const s of [-1, 1]) {
    const m = place([CX + s * (w / 2 + 0.08), T + 3.2, cz], [0, (s * Math.PI) / 2, 0]);
    roundWindow(paint, panes, m, 1, '#5b6f70');
  }
  button(paint, [CX, T + height + 1.45, zMax + 0.08], 0.85, '#dd8a3c', 2, '#f3dcae');
  // Window box with flowers, under the left window.
  wood.add(board(1.9, 0.36, 0.4, 'x', 6), '#9a6a43', move(CX - 2.6, T + 2.35, zMax + 0.3));
  for (let i = 0; i < 7; i++) {
    const x = CX - 3.35 + i * 0.25;
    const y = T + 2.62 + (i % 3) * 0.09;
    paint.add(new THREE.SphereGeometry(0.17, 8, 6), '#6f9440', move(x, y - 0.06, zMax + 0.32));
    const petal = ['#f2a7b8', '#ffd66b', '#fff4dc', '#b9a2e6'][i % 4];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      paint.add(
        new THREE.SphereGeometry(0.06, 6, 5),
        petal,
        move(x + Math.cos(a) * 0.075, y + 0.1 + Math.sin(a) * 0.075, zMax + 0.48),
      );
    }
    paint.add(new THREE.SphereGeometry(0.045, 6, 5), '#e8a437', move(x, y + 0.1, zMax + 0.52));
  }

  // Roof: boards under the shingles, bargeboards, and a ridge log tied with twine.
  const { ridge, eave, half, front: zf, back: zb } = ROOF;
  const len = Math.hypot(half, ridge - eave);
  const pitch = Math.atan2(ridge - eave, half);
  for (const s of [-1, 1]) {
    wood.add(
      board(len, 0.16, zf - zb, 'z', 2),
      '#7d5a3c',
      place(
        [CX + (s * half) / 2, (ridge + eave) / 2 - 0.1, (zf + zb) / 2],
        [0, 0, -s * pitch],
        1,
        'XYZ',
      ),
    );
    bark.add(
      log(
        [CX + s * (half + 0.25), eave - 0.28, zf + 0.05],
        [CX - s * 0.3, ridge + 0.18, zf + 0.05],
        0.2,
        8,
      ),
      '#87633f',
    );
  }
  bark.add(log([CX, ridge + 0.22, zb], [CX, ridge + 0.22, zf + 0.55], 0.3, 10), '#9a6b45');
  paint.add(new THREE.CircleGeometry(0.3, 14), '#dcb880', move(CX, ridge + 0.22, zf + 0.56));
  for (const z of [zf - 1, zf - 3.2, zf - 5.4]) {
    for (let i = 0; i < 3; i++) {
      paint.add(
        new THREE.TorusGeometry(0.33, 0.045, 5, 14),
        '#c9a26a',
        move(CX, ridge + 0.22, z + i * 0.09),
      );
    }
  }
  // The match that is the chimney, on a tin flashing.
  const chx = CX + 2.6;
  const chy = ridge - slope * 2.6;
  wood.add(board(0.5, 3.4, 0.5, 'y', 8), MATCH, move(chx, chy + 1.2, FRONT - 3));
  paint.add(
    new THREE.SphereGeometry(0.42, 14, 10).scale(1, 1.4, 1),
    MATCH_RED,
    move(chx, chy + 3.2, FRONT - 3),
  );
  paint.add(
    new THREE.BoxGeometry(1.1, 0.08, 1.1),
    '#8d979c',
    place([chx, chy + 0.3, FRONT - 3], [0, 0, -pitch], 1, 'XYZ'),
  );
  // A crooked twig from the gable holds the star mobile.
  bark.add(
    tube(
      [
        [xMax - 0.2, T + 6.1, zMax],
        [CX + 4.1, T + 6.75, FRONT + 2],
        [CX + 4.2, T + 6.62, FRONT + 4.2],
      ],
      (t) => 0.14 - t * 0.07,
      { radial: 6, knobbly: 0.25 },
    ),
    LOG,
  );
}

/** Autumn leaves for roof tiles (instanced). */
function shingles(): THREE.InstancedMesh {
  const rand = mulberry32(404);
  const vein = new THREE.Color('#ffffff');
  const leaf = leafGrid({
    segU: 8,
    segV: 4,
    // Toothed edge, pointed tip.
    width: (u) =>
      0.62 *
        Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.07)) ** 0.7 *
        (0.9 + 0.12 * ((u * 8) % 2)) +
      0.02,
    along: (u) => u * 1.75,
    lift: (u, v) => 0.14 * u + 0.07 * (1 - Math.abs(v)) + 0.12 * u * u * Math.abs(v),
    color: (u, v, c) => {
      const mid = Math.max(0, 1 - Math.abs(v) / 0.14);
      const side = Math.max(0, 1 - Math.abs(((u * 5 - Math.abs(v) * 1.2 + 10) % 1) - 0.5) / 0.16);
      c.set('#c9c9c9').lerp(vein, Math.max(mid, side * 0.45));
      c.multiplyScalar(0.72 + 0.35 * u);
    },
  });
  const { ridge, eave, half, front, back } = ROOF;
  const len = Math.hypot(half, ridge - eave);
  const rows = 9;
  const cols = 10;
  const mesh = new THREE.InstancedMesh(
    leaf,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }),
    rows * cols * 2,
  );
  const tones = ['#d3622f', '#c4462f', '#e08a35', '#d9a23c', '#b8452f', '#d97a34'];
  const down = new THREE.Vector3();
  const up = new THREE.Vector3();
  const along = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let i = 0;
  for (const s of [-1, 1]) {
    down.set((s * half) / len, -(ridge - eave) / len, 0);
    up.set((s * (ridge - eave)) / len, half / len, 0);
    for (let r = 0; r < rows; r++) {
      const d = len - 1.35 - (r * (len - 1.1)) / (rows - 1);
      for (let k = 0; k < cols; k++) {
        const z =
          back +
          0.4 +
          ((k + (r % 2 ? 0.5 : 0) + (rand() - 0.5) * 0.25) * (front - back - 0.5)) / (cols - 0.5);
        const twist = (rand() - 0.5) * 0.22;
        const x = down.clone().applyAxisAngle(up, twist);
        along.crossVectors(x, up);
        m.makeBasis(x, up, along);
        const size = 0.92 + rand() * 0.2;
        m.scale(new THREE.Vector3(size, size, size));
        const lift = 0.06 + rand() * 0.05;
        m.setPosition(CX + down.x * d + up.x * lift, ridge + down.y * d + up.y * lift, z);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(
          i,
          c.set(tones[Math.floor(rand() * tones.length)]).multiplyScalar(0.9 + rand() * 0.3),
        );
        i++;
      }
    }
  }
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = 'shingles';
  return mesh;
}

// ───────────────────────────── lights and odds and ends ─────────────────────────────

function fairyLights(paint: Bag, bulbs: Bag): void {
  const string = (a: V3, b: V3, sag: number, n: number) => {
    const at = (t: number): V3 => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
      a[2] + (b[2] - a[2]) * t,
    ];
    paint.add(tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), 0.022, { segs: 12, radial: 4 }), '#4a3826');
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at((i + 0.5) / n);
      paint.add(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 6), '#4a3826', move(x, y - 0.05, z));
      bulbs.add(new THREE.SphereGeometry(0.115, 8, 6), '#ffffff', move(x, y - 0.18, z));
    }
  };
  const { ridge, eave, half, front } = ROOF;
  const post = (s: number): V3 => [CX + s * 7.75, T + 4.4, PORCH.zMax - 0.3];
  string(post(-1), post(1), 0.75, 13);
  for (const s of [-1, 1]) {
    string([CX, ridge - 0.5, front + 0.12], [CX + s * half, eave - 0.2, front + 0.12], 0.45, 6);
    string([CX + s * half, eave - 0.2, front], post(s), 0.6, 6);
    // Trailing off over the roots.
    string(post(s), [CX + s * 12.5, 3.4, PORCH.zMax - 3], 0.5, 5);
  }
}

/** Little things in the corners, and toadstools by the steps. */
function clutter(paint: Bag): void {
  // Thimble bucket.
  const pts = [
    [0, 0],
    [0.36, 0],
    [0.46, 0.72],
    [0.5, 0.74],
    [0.5, 0.8],
    [0.43, 0.8],
    [0.34, 0.08],
    [0, 0.08],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  paint.add(
    new THREE.LatheGeometry(pts, 22),
    (p, _n, c) => {
      const dimple = Math.sin(Math.atan2(p.z, p.x) * 11) * Math.sin(p.y * 40) > 0.3;
      c.set(dimple ? '#8f999e' : '#c3ccd0');
    },
    move(-106.6, T, -110.2),
  );
  paint.add(
    new THREE.TorusGeometry(0.48, 0.02, 5, 20, Math.PI),
    '#a8b1b6',
    place([-106.6, T + 0.72, -110.2], [0.9, 0.5, 0]),
  );
  // Coil of twine.
  for (let i = 0; i < 4; i++) {
    paint.add(
      new THREE.TorusGeometry(0.5 - i * 0.02, 0.08, 6, 22),
      i % 2 ? '#c9a26a' : '#b98f58',
      place([-93.6, T + 0.08 + i * 0.13, -110.3], [Math.PI / 2, i, 0]),
    );
  }
  // Rolled-up leaf bed.
  paint.add(
    new THREE.CylinderGeometry(0.42, 0.42, 1.5, 18),
    (p, n, c) =>
      void c.set(
        Math.abs(n.y) > 0.5 && Math.sin(Math.hypot(p.x, p.z) * 42) > 0 ? '#55702f' : '#7f9a45',
      ),
    place([-93.7, T + 0.42, -113], [Math.PI / 2, 0, 0]),
  );
  for (const z of [-113.4, -112.6]) {
    paint.add(new THREE.TorusGeometry(0.44, 0.035, 5, 18), '#c9a26a', move(-93.7, T + 0.42, z));
  }
  for (const [x, z, r, h, style, lean] of TOADSTOOLS) {
    addMushroom(paint, {
      x,
      z,
      y: heightAt(x, z),
      radius: r,
      height: h,
      style,
      seed: x + z * 3,
      lean,
      detail: 0.4,
    });
  }
}

/** Toadstools beside the steps: x, z, cap radius, height, kind, lean. */
export const TOADSTOOLS: readonly [number, number, number, number, 'red' | 'tan', number][] = [
  [-105.6, -97.6, 1.15, 2.3, 'red', 0.06],
  [-106.9, -96.2, 0.65, 1.2, 'red', -0.1],
  [-104.6, -96.4, 0.45, 0.8, 'red', 0.12],
  [-93.2, -97, 0.95, 1.8, 'red', -0.05],
  [-91.8, -96, 0.55, 1, 'tan', 0.1],
];

export const CLUTTER_COLLIDERS: readonly [number, number, number, number][] = [
  // x, z, radius, height
  [-106.6, -110.2, 0.5, 0.8],
  [-93.6, -110.3, 0.58, 0.55],
  [-93.7, -113, 0.6, 0.84],
];

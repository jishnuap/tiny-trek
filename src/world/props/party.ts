/**
 * The party on the treehouse porch: bunting, paper lanterns, a mushroom table with a cake,
 * and Clementine's cocoon on the table (she hatches during the finale). Built in code.
 */
import * as THREE from 'three';
import { CABIN, PORCH } from '../layout';
import { makeCocoon } from './cocoon';
import { Bag, grid, move, painted, place, tube, type V3 } from './kit';
import { addCap, addStem } from './mushrooms';

const TOP = PORCH.top;

/** Where everyone stands at the party (critter ids, plus Yamika as 'yamika'). */
export const PARTY_SPOTS: Record<string, { x: number; z: number; hover?: number }> = {
  yamika: { x: -100, z: -103.6 },
  snail: { x: -95, z: -104.6 },
  frog: { x: -104.6, z: -101.6 },
  ladybug: { x: -96.4, z: -101.4 },
  bee: { x: -102.6, z: -107.4 },
  glowworm: { x: -97.4, z: -107.5 },
};

/** Facing from a party spot towards the middle of the party (where she stands). */
export function partyFacing(id: string): number {
  const s = PARTY_SPOTS[id];
  const c = PARTY_SPOTS.yamika;
  return Math.atan2(c.x - s.x, c.z - s.z);
}

export const PARTY_TABLE = new THREE.Vector3(-104.6, TOP, -105.4);

const TABLE_TOP = 1.19;
const CAKE_X = 0.36;
const TAU = Math.PI * 2;

/** Three tiers with dripping icing, piped cream, berries and eight candles; returns the wicks. */
function cake(bag: Bag, x: number, y: number, z: number): V3[] {
  // A big button for a plate.
  const plate = [
    [0, 0.02],
    [0.7, 0.02],
    [0.74, 0.07],
    [0.84, 0.08],
    [0.86, 0.03],
    [0.8, 0],
  ].map(([r, h]) => new THREE.Vector2(r, h));
  bag.add(new THREE.LatheGeometry(plate.reverse(), 36), '#6fa7b8', move(x, y, z));

  const tiers: [number, number, string, string, string][] = [
    // radius, height, sponge, icing, cream
    [0.66, 0.36, '#e9a9a0', '#fff6e6', '#fffaf0'],
    [0.46, 0.32, '#f6dfa6', '#f08fa4', '#fff6e6'],
    [0.27, 0.28, '#b9dcb0', '#fff6e6', '#f08fa4'],
  ];
  let base = y + 0.06;
  tiers.forEach(([r, h, sponge, icing, cream], i) => {
    const at = move(x, base, z);
    bag.add(
      new THREE.CylinderGeometry(r, r, h, 40, 4),
      (p, _n, c) =>
        void c.set(sponge).multiplyScalar(Math.abs(p.y + h * 0.1) < h * 0.13 ? 0.82 : 1),
      at.clone().multiply(move(0, h / 2, 0)),
    );
    // Icing: domed top, running down the side in drips of different lengths.
    const drips = 11 - i * 2;
    bag.add(
      grid(9, drips * 8, (u, v, out) => {
        const a = v * TAU;
        const k = Math.floor(v * drips);
        const f = v * drips - k;
        const long = h * (0.3 + 0.4 * (((k * 7 + i * 3) % 5) / 4));
        const drip = h * 0.14 + long * Math.sin(f * Math.PI) ** 1.6;
        if (u < 0.45) {
          const t = u / 0.45;
          out.set(Math.cos(a) * t * r, h + 0.035 - t ** 6 * 0.012, Math.sin(a) * t * r);
        } else {
          const t = (u - 0.45) / 0.55;
          const out2 = r + 0.034 * Math.sin(Math.min(1, t * 3) * Math.PI * 0.5) * (1 - t ** 8);
          out.set(Math.cos(a) * out2, h + 0.02 - t * drip, Math.sin(a) * out2);
        }
      }),
      icing,
      at,
    );
    // Piped cream round the foot.
    const blobs = Math.round(r * 34);
    for (let k = 0; k < blobs; k++) {
      const a = (k / blobs) * TAU;
      bag.add(
        new THREE.ConeGeometry(0.052, 0.085, 7),
        cream,
        at.clone().multiply(move(Math.cos(a) * (r + 0.035), 0.035, Math.sin(a) * (r + 0.035))),
      );
    }
    // Sprinkles on the ledge.
    const inner = tiers[i + 1]?.[0] ?? 0;
    const sprinkle = ['#7ac4ff', '#ffd04f', '#8bd67c', '#c79bff', '#ff7a7a'];
    if (inner) {
      for (let k = 0; k < 34; k++) {
        const a = k * 2.399;
        const d = inner + 0.05 + (((k * 13) % 10) / 10) * (r - inner - 0.1);
        bag.add(
          new THREE.BoxGeometry(0.045, 0.014, 0.014),
          sprinkle[k % 5],
          at.clone().multiply(place([Math.cos(a) * d, h + 0.04, Math.sin(a) * d], [0, k, 0])),
        );
      }
      // Strawberries and blueberries, turn about.
      for (let k = 0; k < 7 - i; k++) {
        const a = (k / (7 - i)) * TAU + i * 0.4;
        const d = (inner + r) / 2 + 0.02;
        const px = Math.cos(a) * d;
        const pz = Math.sin(a) * d;
        if (k % 2) {
          for (const [ox, oz] of [
            [0, 0],
            [0.07, 0.04],
            [0.01, 0.085],
          ]) {
            bag.add(
              new THREE.SphereGeometry(0.042, 9, 7),
              '#49598f',
              at.clone().multiply(move(px + ox, h + 0.07, pz + oz)),
            );
          }
        } else strawberry(bag, at.clone().multiply(place([px, h + 0.1, pz], [0, a, 0.15])), 0.085);
      }
    }
    base += h + 0.03;
  });
  // Candles round the top, a star in the middle.
  const wicks: V3[] = [];
  const colours = ['#7ac4ff', '#ffd04f', '#ff8fa0', '#8bd67c'];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const px = x + Math.cos(a) * 0.2;
    const pz = z + Math.sin(a) * 0.2;
    bag.add(
      new THREE.CylinderGeometry(0.018, 0.018, 0.2, 7, 6),
      (p, _n, c) => void c.set(Math.round(p.y * 30) % 2 ? '#fffaf0' : colours[k % 4]),
      move(px, base + 0.09, pz),
    );
    wicks.push([px, base + 0.25, pz]);
  }
  const star = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + Math.PI / 2;
    const d = k % 2 ? 0.062 : 0.14;
    if (k) star.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    else star.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  bag.add(
    new THREE.ExtrudeGeometry(star, {
      depth: 0.04,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      bevelSegments: 2,
    }),
    '#ffcf45',
    move(x, base + 0.3, z - 0.02),
  );
  bag.add(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 5), '#c98a3a', move(x, base + 0.1, z));
  return wicks;
}

function strawberry(bag: Bag, m: THREE.Matrix4, r: number): void {
  bag.add(
    grid(9, 12, (u, v, out) => {
      const a = v * TAU;
      const d = r * Math.sin(Math.PI * (1 - u) ** 0.75) ** 0.75;
      out.set(Math.cos(a) * d, (u - 0.5) * -r * 2.3, Math.sin(a) * d);
    }),
    (p, _n, c) =>
      void c.set(
        Math.sin(p.y * 130) * Math.sin(Math.atan2(p.z, p.x) * 8) > 0.72 ? '#ffd98a' : '#d93636',
      ),
    m,
  );
  for (let k = 0; k < 5; k++) {
    bag.add(
      new THREE.ConeGeometry(r * 0.22, r * 0.9, 4).translate(0, r * 0.45, 0),
      '#5f9a3c',
      m
        .clone()
        .multiply(place([0, r * 1.02, 0], [(k * TAU) / 5, 0, 1.35], 1, 'YXZ'))
        .multiply(place([0, 0, 0], [0, (k * TAU) / 5, 0])),
    );
  }
}

/** Cups and biscuits among the cake crumbs. */
function treats(bag: Bag): void {
  // Acorn-cup tea.
  for (const [x, z, c] of [
    [-0.28, 0.82, '#b9814c'],
    [-0.25, -0.86, '#a87242'],
  ] as [number, number, string][]) {
    const cup = [
      [0, 0],
      [0.07, 0],
      [0.12, 0.08],
      [0.13, 0.17],
      [0.11, 0.17],
      [0.1, 0.13],
      [0, 0.13],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    bag.add(
      new THREE.LatheGeometry(cup, 16),
      (p, _n, k) =>
        void k.set(p.y < 0.135 && Math.hypot(p.x, p.z) < 0.101 && p.y > 0.12 ? '#e9c9a0' : c),
      move(x, TABLE_TOP - 0.03, z),
    );
    bag.add(
      tube(
        [
          [0.12, 0.14, 0],
          [0.2, 0.13, 0],
          [0.19, 0.05, 0],
          [0.11, 0.05, 0],
        ],
        0.014,
        { segs: 8, radial: 5 },
      ),
      c,
      place([x, TABLE_TOP - 0.03, z], [0, 0.6, 0]),
    );
  }
  for (const [x, z] of [
    [0.95, 0.75],
    [1.08, 0.5],
    [0.72, 0.92],
  ]) {
    bag.add(
      new THREE.CylinderGeometry(0.11, 0.115, 0.045, 14),
      '#d39a55',
      move(x, TABLE_TOP - 0.09, z),
    );
    for (let k = 0; k < 5; k++) {
      bag.add(
        new THREE.SphereGeometry(0.016, 5, 4),
        '#5b3620',
        move(x + Math.cos(k * 2.4) * 0.06, TABLE_TOP - 0.065, z + Math.sin(k * 2.4) * 0.06),
      );
    }
  }
}

export class PartySet {
  readonly group = new THREE.Group();
  /** The cocoon on the table, at the spot the butterfly comes out of. */
  readonly cocoon: THREE.Mesh;
  private readonly lanterns: THREE.MeshStandardMaterial;
  private readonly flame: THREE.MeshStandardMaterial;
  private wiggle = 0;

  constructor() {
    this.group.name = 'party';
    const m = (color: string, o: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });

    // Mushroom table, the birthday-sized cake and a few treats, in one mesh; the flames glow.
    const table = new THREE.Group();
    table.position.copy(PARTY_TABLE);
    const bag = new Bag();
    const spread = {
      radius: 1.42,
      height: TABLE_TOP,
      style: 'tan',
      seed: 4,
      detail: 1,
      dome: 0.55,
    } as const;
    addCap(bag, spread);
    addStem(bag, spread);
    const flames = cake(bag, CAKE_X, TABLE_TOP - 0.02, -0.05);
    treats(bag);
    this.flame = m('#ffd27a', { emissive: '#ffb040', emissiveIntensity: 3 });
    const flame = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.036, 8, 6).scale(1, 1.9, 1),
      this.flame,
      flames.length,
    );
    flames.forEach((f, i) => flame.setMatrixAt(i, move(...f)));
    table.add(bag.mesh(painted, 'party-table'), flame);

    // Clementine's cocoon, brought home for the party.
    this.cocoon = makeCocoon(0.9);
    this.cocoon.position.set(-0.78, TABLE_TOP + 0.58, 0.1);
    table.add(this.cocoon);
    this.group.add(table);

    // Bunting: two strings of little flags from the cabin's front corners to the porch's.
    const colours = ['#ff7a7a', '#ffd27a', '#8be38b', '#7ac4ff', '#d49bff'];
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-0.22, 0, 0, 0.22, 0, 0, 0, -0.42, 0], 3),
    );
    flagGeo.computeVertexNormals();
    const lines: [THREE.Vector3, THREE.Vector3][] = [
      [
        new THREE.Vector3(CABIN.xMin, TOP + 5.2, CABIN.zMax),
        new THREE.Vector3(PORCH.xMin + 0.3, TOP + 2.4, PORCH.zMax - 0.3),
      ],
      [
        new THREE.Vector3(CABIN.xMax, TOP + 5.2, CABIN.zMax),
        new THREE.Vector3(PORCH.xMax - 0.3, TOP + 2.4, PORCH.zMax - 0.3),
      ],
    ];
    const perLine = 12;
    const flags = new THREE.InstancedMesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }),
      perLine * lines.length,
    );
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    let i = 0;
    for (const [a, b] of lines) {
      const yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      for (let k = 0; k < perLine; k++) {
        const t = (k + 0.5) / perLine;
        p.lerpVectors(a, b, t);
        p.y -= Math.sin(t * Math.PI) * 0.7;
        flags.setMatrixAt(i, mat.compose(p, q, one));
        flags.setColorAt(i, c.set(colours[i % colours.length]));
        i++;
      }
    }
    this.group.add(flags);

    // Paper lanterns hanging along the front of the porch.
    this.lanterns = m('#ffb36b', { emissive: '#e0702a', emissiveIntensity: 0.5 });
    const lanternGeo = new THREE.SphereGeometry(0.32, 14, 10).scale(1, 0.85, 1);
    const lanterns = new THREE.InstancedMesh(lanternGeo, this.lanterns, 4);
    [-105.5, -102, -98, -94.5].forEach((x, k) => {
      lanterns.setMatrixAt(k, mat.makeTranslation(x, TOP + 3.3 + (k % 2) * 0.3, PORCH.zMax - 0.6));
    });
    this.group.add(lanterns);

    this.group.visible = false;
  }

  /** Cocoon wobble, 0 = still, 1 = about to hatch. */
  setWiggle(amount: number): void {
    this.wiggle = amount;
  }

  update(_dt: number, time: number, night: number): void {
    if (!this.group.visible) return;
    this.flame.emissiveIntensity = 3 + Math.sin(time * 13) * 0.6 + Math.sin(time * 7.3) * 0.4;
    this.lanterns.emissiveIntensity = 0.35 + night * 0.25;
    const w = this.wiggle;
    this.cocoon.rotation.z = Math.sin(time * 14) * 0.18 * w;
    this.cocoon.rotation.x = Math.sin(time * 11 + 1) * 0.1 * w;
  }
}

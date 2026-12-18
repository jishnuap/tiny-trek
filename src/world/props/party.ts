/**
 * The party on the treehouse porch: bunting, paper lanterns, a mushroom table with a cake,
 * and Clementine's cocoon on the table (she hatches during the finale). Built in code.
 */
import * as THREE from 'three';
import { CABIN, PORCH } from '../layout';
import { mergeParts } from './merge';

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

    // Mushroom table.
    const table = new THREE.Group();
    table.position.copy(PARTY_TABLE);
    // Table, cake and candle in one mesh (vertex colours); the flame glows on its own.
    const body = mergeParts([
      [new THREE.CylinderGeometry(0.25, 0.35, 1, 12).translate(0, 0.5, 0), '#efe2c8'],
      [new THREE.CylinderGeometry(1.1, 1.0, 0.22, 24).translate(0, 1.08, 0), '#e7af68'],
      [new THREE.CylinderGeometry(0.5, 0.5, 0.36, 20).translate(0.25, 1.37, 0), '#f6bfa1'],
      [new THREE.CylinderGeometry(0.32, 0.32, 0.28, 20).translate(0.25, 1.69, 0), '#fbf3e2'],
      [new THREE.CylinderGeometry(0.035, 0.035, 0.3, 6).translate(0.25, 1.98, 0), '#7ac4ff'],
    ]);
    this.flame = m('#ffd27a', { emissive: '#ffb040', emissiveIntensity: 3 });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 1.8, 1), this.flame);
    flame.position.set(0.25, 2.2, 0);
    table.add(body, flame);

    // Clementine's cocoon, brought home for the party.
    this.cocoon = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.3, 0.55, 6, 12),
      m('#f3ead2', { roughness: 0.95 }),
    );
    this.cocoon.position.set(-0.45, 1.19 + 0.58, 0.1);
    this.cocoon.castShadow = true;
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

/**
 * Clementine, after her nap: a butterfly built in code (a soft body and two pairs of painted
 * wings that flap). She can fly along a path, circle, or settle somewhere and slowly fan.
 */
import * as THREE from 'three';
import { Bag, grid, move, painted, place, tube, type V3 } from '../props/kit';
import { butterflyWingGeometry, butterflyWingTexture } from '../props/wings';

/** Her body: the green caterpillar's face and blush, a fuzzy middle, and still the scarf. */
function makeBody(): THREE.Mesh {
  const bag = new Bag();
  const green = '#8cc153';
  // Tail: tapering, with soft bands.
  bag.add(
    grid(
      14,
      14,
      (u, v, out) => {
        const a = v * Math.PI * 2;
        const r =
          0.085 *
          Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) ** 0.6 *
          (1 + 0.1 * Math.sin(u * 30));
        out.set(Math.cos(a) * r, Math.sin(a) * r - u * u * 0.06, 0.02 - u * 0.55);
      },
      { flip: true },
    ),
    (p, _n, c) => void c.set(Math.sin(p.z * 55) > 0.2 ? '#5f9c86' : '#a5cf6a'),
  );
  const ball = (r: number, color: string, at: V3, scale: V3 = [1, 1, 1], seg = 14) =>
    bag.add(
      new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)),
      color,
      place(at, [0, 0, 0], scale),
    );
  ball(0.115, green, [0, 0.01, 0.1], [1, 1, 1.25]);
  ball(0.17, '#9bd05e', [0, 0.06, 0.36], [1.05, 1, 0.98], 20);
  // Face.
  for (const s of [-1, 1]) {
    ball(0.036, '#2a1c18', [s * 0.072, 0.085, 0.508], [0.85, 1.25, 0.55], 10);
    ball(0.012, '#ffffff', [s * 0.072 + 0.01, 0.105, 0.53], [1, 1, 0.6], 6);
    ball(0.032, '#f2938a', [s * 0.112, 0.03, 0.487], [1.2, 0.75, 0.4], 8);
    // Antennae with round tips.
    bag.add(
      tube(
        [
          [s * 0.06, 0.2, 0.36],
          [s * 0.1, 0.32, 0.4],
          [s * 0.17, 0.41, 0.5],
        ],
        0.012,
        { segs: 8, radial: 5 },
      ),
      '#5f7f34',
    );
    ball(0.03, '#f08a3c', [s * 0.17, 0.415, 0.505], [1, 1, 1], 8);
    // Little arms.
    ball(0.034, green, [s * 0.1, -0.05, 0.2], [0.8, 1.5, 0.8], 8);
  }
  bag.add(
    new THREE.TorusGeometry(0.042, 0.008, 5, 12, Math.PI).rotateZ(Math.PI),
    '#3c2a1c',
    move(0, 0.05, 0.522),
  );
  // Scarf.
  bag.add(
    new THREE.TorusGeometry(0.115, 0.042, 8, 20),
    (p, _n, c) => void c.set(Math.sin(Math.atan2(p.y, p.x) * 16) > 0 ? '#e0662c' : '#c9501f'),
    place([0, 0.02, 0.215], [0.12, 0, 0]),
  );
  bag.add(
    new THREE.BoxGeometry(0.075, 0.2, 0.03),
    '#d85a25',
    place([0.05, -0.12, 0.25], [-0.2, 0, 0.12]),
  );
  return bag.mesh(painted, 'clementine', true);
}

export class Butterfly {
  readonly root = new THREE.Group();
  private readonly left = new THREE.Group();
  private readonly right = new THREE.Group();
  private flap = 0;
  private readonly target = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  /** Flying: moves towards `target`; settled: sits still and fans slowly. */
  private settled = false;
  private orbit: { center: THREE.Vector3; radius: number; height: number } | null = null;

  constructor(private readonly size = 0.9) {
    this.scaleTo = size;
    const tex = butterflyWingTexture();
    const wingMat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.65,
      emissive: '#ffffff',
      emissiveMap: tex,
      emissiveIntensity: 0.22,
    });
    const wing = butterflyWingGeometry(0.98);
    for (const [side, group] of [
      [1, this.right],
      [-1, this.left],
    ] as const) {
      const w = new THREE.Mesh(wing, wingMat);
      w.scale.x = side;
      w.castShadow = true;
      group.position.set(side * 0.06, 0.08, 0.1);
      group.add(w);
      this.root.add(group);
    }
    this.root.add(makeBody());
    this.root.scale.setScalar(size);
    this.root.visible = false;
  }

  /** Tiny (still drawn, so its materials are ready) until it hatches. */
  setTiny(tiny: boolean): void {
    this.scaleTo = tiny ? 0.001 : this.size;
    this.root.scale.setScalar(this.scaleTo);
  }

  /** A share of its full size (smaller while it sits on her hat). */
  setScale(k: number): void {
    this.scaleTo = this.size * k;
  }

  /** The size it eases towards (so it shrinks gently, not in a pop). */
  private scaleTo = 1;

  /** Fly to a point (and stay there, fluttering). */
  flyTo(p: THREE.Vector3): void {
    this.settled = false;
    this.orbit = null;
    this.target.copy(p);
  }

  /** Circle round a point. */
  circle(center: THREE.Vector3, radius: number, height: number): void {
    this.settled = false;
    this.orbit = { center: center.clone(), radius, height };
  }

  /** Sit at a point, wings slowly fanning. */
  settle(p: THREE.Vector3): void {
    this.flyTo(p);
    this.settled = true;
  }

  place(p: THREE.Vector3): void {
    this.root.position.copy(p);
    this.target.copy(p);
  }

  update(dt: number, time: number): void {
    if (!this.root.visible) return;
    const s = this.root.scale.x;
    if (s !== this.scaleTo) {
      this.root.scale.setScalar(s + (this.scaleTo - s) * (1 - Math.exp(-6 * dt)));
    }
    if (this.orbit) {
      const a = time * 0.9;
      this.target.set(
        this.orbit.center.x + Math.cos(a) * this.orbit.radius,
        this.orbit.center.y + this.orbit.height + Math.sin(time * 2) * 0.3,
        this.orbit.center.z + Math.sin(a) * this.orbit.radius,
      );
    }
    const p = this.root.position;
    const toward = this.look.subVectors(this.target, p);
    const dist = toward.length();
    const arrived = dist < 0.05;
    if (!arrived) {
      p.addScaledVector(toward, Math.min(1, dt * (this.settled ? 2.5 : 1.8)));
      const yaw = Math.atan2(toward.x, toward.z);
      this.root.rotation.y +=
        Math.atan2(Math.sin(yaw - this.root.rotation.y), Math.cos(yaw - this.root.rotation.y)) *
        Math.min(1, dt * 5);
    }
    // A little bob while flying.
    const resting = this.settled && dist < 0.3;
    if (!resting) p.y += Math.sin(time * 9) * 0.01;
    this.flap += dt * (resting ? 2 : 16);
    const open = resting ? 0.35 + Math.sin(this.flap) * 0.3 : Math.sin(this.flap) * 0.9;
    this.right.rotation.z = open;
    this.left.rotation.z = -open;
  }
}

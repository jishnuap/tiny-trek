/**
 * Clementine, after her nap: a butterfly built in code (a soft body and two pairs of painted
 * wings that flap). She can fly along a path, circle, or settle somewhere and slowly fan.
 */
import * as THREE from 'three';

function wingTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // One wing, root at the left edge: warm orange with a dark rim and cream spots.
  const grad = g.createRadialGradient(10, 64, 4, 10, 64, 118);
  grad.addColorStop(0, '#ffcf6a');
  grad.addColorStop(0.65, '#ff9a3c');
  grad.addColorStop(0.85, '#d9662b');
  grad.addColorStop(1, '#5a2e1c');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(64, 64, 62, 54, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff3d6';
  for (const [x, y, r] of [
    [100, 40, 7],
    [108, 64, 6],
    [98, 88, 7],
    [70, 30, 4],
  ]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
    const tex = wingTexture();
    const wingMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.7,
      emissive: '#ff9a3c',
      emissiveIntensity: 0.25,
    });
    const upper = new THREE.PlaneGeometry(1, 0.9).translate(0.5, 0.2, 0);
    const lower = new THREE.PlaneGeometry(0.7, 0.6).translate(0.35, -0.3, 0);
    for (const [side, group] of [
      [1, this.right],
      [-1, this.left],
    ] as const) {
      for (const geo of [upper, lower]) {
        const w = new THREE.Mesh(geo, wingMat);
        // Wings lie flat (in the xz plane), pointing out to this side.
        w.rotation.x = -Math.PI / 2;
        if (side < 0) w.scale.x = -1;
        group.add(w);
      }
      this.root.add(group);
    }
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.07, 0.55, 4, 8).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#4a3428', roughness: 0.8 }),
    );
    this.root.add(body);
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 0.4, 3),
        body.material as THREE.Material,
      );
      a.position.set(s * 0.06, 0.12, 0.42);
      a.rotation.set(0.9, 0, s * 0.3);
      this.root.add(a);
    }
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

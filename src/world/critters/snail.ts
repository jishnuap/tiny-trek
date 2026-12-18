/**
 * Mr. Snail (Professor Pemberton), built in code until his M6 model: a spiral shell swept
 * along a shrinking log spiral, a soft body, eye stalks. He breathes, sways his stalks and
 * turns his head towards Yamika. His spectacles sit on an anchor in front of his eyes.
 */
import * as THREE from 'three';
import type { Collider, Physics } from '../../core/physics';
import { heightAt } from '../layout';

const SHELL = '#b5703c';
const SHELL_BAND = '#ecc995';
const BODY = '#d8c79a';
const BODY_DARK = '#bfa877';

export class Snail {
  readonly root = new THREE.Group();
  /** Where his spectacles go. */
  readonly glassesAnchor = new THREE.Group();
  /** Speech/prompt anchor (top of his head), world space. */
  readonly headTop = new THREE.Vector3();
  /** Interaction point (front of his body, on the ground), world space. */
  readonly talkPoint = new THREE.Vector3();
  private readonly head = new THREE.Group();
  private readonly stalks: THREE.Group[] = [];
  private readonly body: THREE.Mesh;
  private readonly shell: THREE.Mesh;
  private collider: Collider;
  private yaw: number;
  private hopT = 1;
  private headYaw = 0;
  private slide: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  private readonly tmp = new THREE.Vector3();

  constructor(physics: Physics, x: number, z: number, facing: number) {
    this.yaw = facing;
    this.root.position.set(x, heightAt(x, z), z);
    this.root.rotation.y = facing;

    // Body: a long soft slug along +Z (his forward), head end raised.
    const bodyMat = new THREE.MeshStandardMaterial({ color: BODY, roughness: 0.55 });
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 2.8, 6, 16), bodyMat);
    this.body.rotation.x = Math.PI / 2;
    this.body.scale.set(1.15, 1, 0.75);
    this.body.position.set(0, 0.42, 0.2);
    this.body.castShadow = this.body.receiveShadow = true;
    this.root.add(this.body);
    // Frilly foot skirt.
    const skirt = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.62, 2.9, 4, 16),
      new THREE.MeshStandardMaterial({ color: BODY_DARK, roughness: 0.7 }),
    );
    skirt.rotation.x = Math.PI / 2;
    skirt.scale.set(1.25, 1, 0.3);
    skirt.position.set(0, 0.12, 0.2);
    this.root.add(skirt);

    // Head and neck at the front.
    this.head.position.set(0, 0.7, 1.75);
    this.root.add(this.head);
    const neck = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), bodyMat);
    neck.scale.set(1, 1.2, 1);
    neck.position.set(0, 0.35, 0);
    neck.castShadow = true;
    this.head.add(neck);
    // Smile and cheeks.
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.035, 6, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#6b4a2e' }),
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.28, 0.6);
    this.head.add(smile);
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#e7a07a', roughness: 0.8 }),
      );
      cheek.scale.set(1, 0.6, 0.4);
      cheek.position.set(s * 0.33, 0.36, 0.52);
      this.head.add(cheek);
    }
    // Eye stalks.
    const white = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.3 });
    const pupil = new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.2 });
    for (const s of [-1, 1]) {
      const stalk = new THREE.Group();
      stalk.position.set(s * 0.25, 0.75, 0.1);
      stalk.rotation.z = -s * 0.28;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.8, 8), bodyMat);
      rod.position.y = 0.4;
      stalk.add(rod);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), white);
      eye.position.y = 0.85;
      stalk.add(eye);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), pupil);
      p.position.set(0, 0.87, 0.15);
      stalk.add(p);
      this.head.add(stalk);
      this.stalks.push(stalk);
    }
    // Spectacles sit in front of the eyes (the glasses model is 0.5 between lens centres).
    this.glassesAnchor.position.set(0, 1.35, 0.32);
    this.glassesAnchor.scale.setScalar(1.15);
    this.head.add(this.glassesAnchor);

    // Shell on his back.
    this.shell = new THREE.Mesh(
      shellGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
    );
    this.shell.position.set(0, 1.85, -0.35);
    this.shell.rotation.y = Math.PI / 2;
    this.shell.castShadow = this.shell.receiveShadow = true;
    this.root.add(this.shell);

    this.collider = physics.addBox(new THREE.Vector3(), new THREE.Vector3(1.2, 1.6, 2.2));
    this.syncCollider();
    this.updateAnchors();
  }

  private syncCollider(): void {
    this.collider.setTranslation({
      x: this.root.position.x,
      y: this.root.position.y + 1.4,
      z: this.root.position.z,
    });
    this.collider.setRotation(
      new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw),
    );
  }

  private updateAnchors(): void {
    this.root.updateMatrixWorld(true);
    this.head.localToWorld(this.headTop.set(0, 2.1, 0));
    this.root.localToWorld(this.talkPoint.set(0, 0, 2.5));
  }

  /** Slides a few steps aside (after his quest), out of the path. */
  slideTo(x: number, z: number, instant = false): void {
    const to = new THREE.Vector3(x, heightAt(x, z), z);
    if (instant) {
      this.root.position.copy(to);
      this.syncCollider();
      this.updateAnchors();
      return;
    }
    this.slide = { from: this.root.position.clone(), to, t: 0 };
  }

  /** A happy little hop (when he gets his spectacles back). */
  hop(): void {
    this.hopT = 0;
  }

  update(dt: number, time: number, yamika: THREE.Vector3): void {
    if (this.hopT < 1) {
      this.hopT = Math.min(1, this.hopT + dt / 0.6);
      const h = Math.sin(this.hopT * Math.PI * 2) * (1 - this.hopT);
      this.body.position.y = 0.42 + Math.max(0, h) * 0.5;
      this.head.position.y = 0.7 + Math.max(0, h) * 0.7;
      this.shell.rotation.z = h * 0.15;
    }
    // Breathing and stalk sway.
    const breathe = Math.sin(time * 1.6);
    this.body.scale.y = 1 + breathe * 0.03;
    this.shell.position.y = 1.85 + breathe * 0.03;
    this.stalks.forEach((s, i) => {
      s.rotation.x = Math.sin(time * 1.3 + i * 1.7) * 0.12;
    });

    if (this.slide) {
      this.slide.t = Math.min(1, this.slide.t + dt / 4);
      const a = this.slide.t * this.slide.t * (3 - 2 * this.slide.t);
      this.root.position.lerpVectors(this.slide.from, this.slide.to, a);
      this.root.position.y = heightAt(this.root.position.x, this.root.position.z);
      // A happy little wiggle while he goes.
      this.root.rotation.z = Math.sin(time * 8) * 0.03 * (1 - a);
      if (this.slide.t >= 1) {
        this.slide = null;
        this.syncCollider();
      }
    }

    // Turn his head towards her when she's near.
    this.tmp.copy(yamika).sub(this.root.position);
    const dist = Math.hypot(this.tmp.x, this.tmp.z);
    let want = 0;
    if (dist < 10) {
      const world = Math.atan2(this.tmp.x, this.tmp.z);
      want = THREE.MathUtils.clamp(wrap(world - this.yaw), -1.1, 1.1);
    }
    this.headYaw += (want - this.headYaw) * (1 - Math.exp(-4 * dt));
    this.head.rotation.y = this.headYaw;
    this.updateAnchors();
  }
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * A tube swept along a shrinking logarithmic spiral in the XY plane, its radius shrinking
 * with it, so the coils overlap like a real shell. Alternating cream bands.
 */
function shellGeometry(): THREE.BufferGeometry {
  const turns = 2.6;
  const segs = 140;
  const ring = 20;
  const k = 0.28; // spiral tightness
  const R = 1.25;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const a = new THREE.Color(SHELL);
  const b = new THREE.Color(SHELL_BAND);
  const c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * turns * Math.PI * 2;
    const r = R * Math.exp(-k * t);
    const cx = Math.cos(t) * r * 0.55;
    const cy = Math.sin(t) * r * 0.55;
    const tube = r * 0.62;
    const nx = Math.cos(t);
    const ny = Math.sin(t);
    // Bands that follow the coil, softly blended.
    const band = 0.5 + 0.5 * Math.cos(t * 3);
    c.copy(a).lerp(b, THREE.MathUtils.smoothstep(band, 0.65, 0.95) * 0.85);
    for (let j = 0; j < ring; j++) {
      const p = (j / ring) * Math.PI * 2;
      const cp = Math.cos(p);
      const sp = Math.sin(p);
      pos.push(cx + nx * cp * tube, cy + ny * cp * tube, sp * tube * 0.85);
      const shade = 0.82 + 0.18 * cp;
      col.push(c.r * shade, c.g * shade, c.b * shade);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < ring; j++) {
      const p0 = i * ring + j;
      const p1 = i * ring + ((j + 1) % ring);
      const q0 = p0 + ring;
      const q1 = p1 + ring;
      idx.push(p0, q0, p1, p1, q0, q1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

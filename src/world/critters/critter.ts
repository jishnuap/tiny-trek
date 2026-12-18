/**
 * A garden critter: a generated model (models.ts) brought to life in code. Critters breathe,
 * turn to look at Yamika when she comes close, hop when happy, slide to new spots, and each
 * has a little idle quirk. They are solid (one box collider) and have an anchor where items
 * handed to them sit (Mr. Snail's spectacles).
 */
import * as THREE from 'three';
import type { Collider, Physics } from '../../core/physics';
import { heightAt } from '../layout';
import { critterMesh, type CritterModelId } from './models';

export type Quirk = 'spectacles' | 'croak' | 'wave' | 'doze' | 'wiggle' | 'glow';

export interface CritterSpec {
  id: string;
  model: CritterModelId;
  /** World units (Yamika is 1). */
  height: number;
  x: number;
  z: number;
  /** Explicit feet height; default the terrain. */
  y?: number;
  facing: number;
  /** Collider half-width (and how far in front of them she stands to talk). */
  radius: number;
  quirk: Quirk;
}

const LOOK_RANGE = 9;
const LOOK_LIMIT = 0.9;

export class Critter {
  readonly root = new THREE.Group();
  /** Hops, squashes and tilts happen here. */
  private readonly pose = new THREE.Group();
  /** Where items handed to them sit (their frame). */
  readonly anchor = new THREE.Group();
  /** Bubble/prompt anchor above the head, world space. */
  readonly headTop = new THREE.Vector3();
  /** Where she stands to talk (in front of them, on the ground), world space. */
  readonly talkPoint = new THREE.Vector3();
  /** Asleep: nods and snores until woken (the bee). */
  asleep = false;
  /** Hovers a little off the ground (the bee once awake). */
  hover = 0;

  private collider: Collider | null = null;
  private base: number;
  private lookYaw = 0;
  private hopT = 1;
  private quirkT = 1;
  private nextQuirk = 3 + Math.random() * 4;
  private slide: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  private glowMat: THREE.MeshStandardMaterial | null = null;
  private zzz: THREE.Sprite | null = null;
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly physics: Physics,
    readonly spec: CritterSpec,
  ) {
    this.base = spec.facing;
    this.root.position.set(spec.x, spec.y ?? heightAt(spec.x, spec.z), spec.z);
    this.root.rotation.y = spec.facing;
    this.root.add(this.pose);
    const body = critterMesh(spec.model, spec.height);
    this.pose.add(body);
    this.pose.add(this.anchor);

    if (spec.quirk === 'glow') {
      // The glowworm's tail light: the whole body glows softly, pulsing.
      body.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
          const m = o.material.clone();
          m.emissive = new THREE.Color('#d6ff7a');
          m.emissiveMap = m.map;
          o.material = m;
          this.glowMat = m;
        }
      });
    }
    if (spec.quirk === 'doze') {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: zzzTexture(), depthWrite: false }),
      );
      s.scale.set(0.9, 0.9, 1);
      s.position.set(0.5, spec.height + 0.5, 0);
      this.pose.add(s);
      this.zzz = s;
    }
    this.syncCollider();
    this.updateAnchors();
  }

  get id(): string {
    return this.spec.id;
  }

  /** Hidden critters (e.g. riding on her head as an item) have no collider. */
  setVisible(v: boolean): void {
    this.root.visible = v;
    this.syncCollider();
  }

  hop(): void {
    this.hopT = 0;
  }

  /** Slides (over ~4 s) or jumps (instant) to a new spot, turning to face `facing`. */
  slideTo(x: number, z: number, instant: boolean, facing = this.base, y?: number): void {
    const to = new THREE.Vector3(x, y ?? heightAt(x, z), z);
    this.base = facing;
    if (instant) {
      this.slide = null;
      this.root.position.copy(to);
      this.root.rotation.y = facing;
      this.syncCollider();
      this.updateAnchors();
      return;
    }
    this.slide = { from: this.root.position.clone(), to, t: 0 };
    // No collider while sliding (it would stay behind at the old spot); back on arrival.
    if (this.collider) this.physics.remove(this.collider);
    this.collider = null;
  }

  private syncCollider(): void {
    if (this.collider) this.physics.remove(this.collider);
    this.collider = null;
    if (!this.root.visible) return;
    const { radius, height } = this.spec;
    const p = this.root.position;
    this.collider = this.physics.addBox(
      new THREE.Vector3(p.x, p.y + height * 0.45, p.z),
      new THREE.Vector3(radius, height * 0.45, radius),
    );
  }

  private updateAnchors(): void {
    const r = this.root;
    this.headTop.set(0, this.spec.height + 0.15 + this.hover, 0);
    r.localToWorld(this.headTop);
    // Talk point in front along their resting facing (not the look turn).
    const f = this.base;
    const d = this.spec.radius + 1.3;
    this.talkPoint.set(
      r.position.x + Math.sin(f) * d,
      r.position.y,
      r.position.z + Math.cos(f) * d,
    );
  }

  update(dt: number, time: number, yamika: THREE.Vector3): void {
    if (!this.root.visible) return;
    const h = this.spec.height;
    // Breathing.
    const breathe = Math.sin(time * 1.7 + this.spec.x);
    let sy = 1 + breathe * 0.025;
    let sxz = 1 - breathe * 0.012;
    let tiltZ = 0;
    let tiltX = 0;
    let lift = this.hover > 0 ? this.hover + Math.sin(time * 2.4) * 0.12 : 0;

    // Happy hop.
    if (this.hopT < 1) {
      this.hopT = Math.min(1, this.hopT + dt / 0.7);
      const b = Math.sin(this.hopT * Math.PI * 2) * (1 - this.hopT);
      lift += Math.max(0, b) * h * 0.35;
      sy *= 1 + b * 0.12;
      sxz *= 1 - b * 0.06;
    }

    // Idle quirk every few seconds.
    this.nextQuirk -= dt;
    if (this.nextQuirk <= 0 && this.hopT >= 1) {
      this.quirkT = 0;
      this.nextQuirk = 5 + Math.random() * 5;
    }
    if (this.quirkT < 1) {
      this.quirkT = Math.min(1, this.quirkT + dt / 1.2);
      const q = this.quirkT;
      const env = Math.sin(q * Math.PI);
      switch (this.spec.quirk) {
        case 'spectacles': // a little head tilt to straighten his spectacles
          tiltZ = Math.sin(q * Math.PI * 3) * 0.06 * env;
          this.anchor.rotation.z = Math.sin(q * Math.PI * 4) * 0.12 * env;
          break;
        case 'croak': // two throat puffs
          sxz *= 1 + Math.max(0, Math.sin(q * Math.PI * 4)) * 0.08;
          break;
        case 'wave': // a happy side-to-side rock
          tiltZ = Math.sin(q * Math.PI * 4) * 0.12 * env;
          break;
        case 'wiggle': // scrunch and stretch
          sy *= 1 + Math.sin(q * Math.PI * 4) * 0.06 * env;
          break;
        default:
          break;
      }
    }
    if (this.asleep) {
      // Slow nod while dozing; the snore sprite drifts up and fades.
      tiltX = 0.12 + Math.sin(time * 1.1) * 0.08;
      sy *= 1 + Math.sin(time * 1.1) * 0.03;
    }
    if (this.zzz) {
      this.zzz.visible = this.asleep;
      const t = (time * 0.5) % 1;
      this.zzz.position.y = h + 0.3 + t * 0.8;
      this.zzz.material.opacity = Math.sin(t * Math.PI);
    }
    if (this.glowMat) this.glowMat.emissiveIntensity = 0.45 + Math.sin(time * 2.2) * 0.2;

    this.pose.position.y = lift;
    this.pose.scale.set(sxz, sy, sxz);
    this.pose.rotation.set(tiltX, 0, tiltZ);

    if (this.slide) {
      this.slide.t = Math.min(1, this.slide.t + dt / 4);
      const a = this.slide.t * this.slide.t * (3 - 2 * this.slide.t);
      this.root.position.lerpVectors(this.slide.from, this.slide.to, a);
      this.pose.rotation.z += Math.sin(time * 8) * 0.04 * (1 - a);
      if (this.slide.t >= 1) {
        this.slide = null;
        this.syncCollider();
      }
    }

    // Turn towards her when she's close (asleep critters don't).
    this.tmp.copy(yamika).sub(this.root.position);
    const dist = Math.hypot(this.tmp.x, this.tmp.z);
    let want = 0;
    if (dist < LOOK_RANGE && !this.asleep) {
      want = THREE.MathUtils.clamp(
        wrap(Math.atan2(this.tmp.x, this.tmp.z) - this.base),
        -LOOK_LIMIT,
        LOOK_LIMIT,
      );
    }
    this.lookYaw += (want - this.lookYaw) * (1 - Math.exp(-3 * dt));
    this.root.rotation.y = this.base + this.lookYaw;
    this.updateAnchors();
  }
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

let zzzTex: THREE.Texture | null = null;
function zzzTexture(): THREE.Texture {
  if (zzzTex) return zzzTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.font = 'bold 44px system-ui, sans-serif';
  g.fillStyle = '#fff8e6';
  g.strokeStyle = '#5a4630';
  g.lineWidth = 6;
  for (const [t, x, y, s] of [
    ['z', 18, 110, 0.7],
    ['z', 48, 78, 0.85],
    ['Z', 80, 46, 1],
  ] as const) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.strokeText(t, 0, 0);
    g.fillText(t, 0, 0);
    g.restore();
  }
  zzzTex = new THREE.CanvasTexture(c);
  zzzTex.colorSpace = THREE.SRGBColorSpace;
  return zzzTex;
}

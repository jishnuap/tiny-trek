/**
 * No-penalty water: falling into the stream (or out of the world) makes a splash, a short
 * fade, and puts Yamika back at the last safe spot she stood on, away from the water.
 */
import * as THREE from 'three';
import type { Input } from '../core/input';
import { palette } from '../render/palette';
import { heightAt, streamDistance, WORLD } from '../world/layout';
import type { Player } from './player';

const SAFE_SAMPLE_INTERVAL = 0.2;
export const SAFE_STREAM_DISTANCE = WORLD.channelOuter * WORLD.maxWidthScale + 1.5;
const FADE_OUT = 0.35;
const HOLD = 0.15;
const FADE_IN = 0.35;

export class Respawn {
  private readonly safe: THREE.Vector3[] = [];
  private sinceSample = 0;
  private state: 'idle' | 'out' | 'hold' | 'in' = 'idle';
  private timer = 0;
  private target = new THREE.Vector3();
  private readonly fade: HTMLDivElement;
  private readonly splash: Splash;
  onRespawn?: () => void;
  /** She fell in the water (for the splash sound). */
  onSplash?: () => void;

  constructor(
    private readonly player: Player,
    private readonly input: Input,
    scene: THREE.Scene,
  ) {
    this.fade = document.createElement('div');
    Object.assign(this.fade.style, {
      position: 'fixed',
      inset: '0',
      background: palette.uiCream,
      opacity: '0',
      pointerEvents: 'none',
      zIndex: '20',
    });
    document.body.appendChild(this.fade);
    this.splash = new Splash(scene);
  }

  /** Forget history, e.g. after a teleport. */
  reset(): void {
    this.safe.length = 0;
    this.safe.push(this.player.position.clone());
  }

  fixedUpdate(dt: number): void {
    const p = this.player.position;

    if (this.state === 'idle') {
      this.sinceSample += dt;
      if (
        this.sinceSample >= SAFE_SAMPLE_INTERVAL &&
        this.player.grounded &&
        streamDistance(p.x, p.z) > SAFE_STREAM_DISTANCE
      ) {
        this.sinceSample = 0;
        const last = this.safe[this.safe.length - 1];
        if (!last || last.distanceToSquared(p) > 1) {
          this.safe.push(p.clone());
          if (this.safe.length > 30) this.safe.shift();
        }
      }
      const inWater = p.y < WORLD.waterLevel - 0.3 && heightAt(p.x, p.z) < WORLD.waterLevel;
      if (inWater || p.y < -40) this.begin(inWater);
    }
  }

  private begin(splash: boolean): void {
    const p = this.player.position;
    if (splash) {
      this.splash.play(new THREE.Vector3(p.x, WORLD.waterLevel + 0.02, p.z));
      this.onSplash?.();
    }
    this.target.copy(this.safe[this.safe.length - 1] ?? p);
    this.state = 'out';
    this.timer = 0;
    this.input.enabled = false;
  }

  /** Per-frame: fade overlay and splash animation. */
  update(dt: number): void {
    this.splash.update(dt);
    if (this.state === 'idle') return;
    this.timer += dt;
    if (this.state === 'out') {
      this.fade.style.opacity = String(Math.min(1, this.timer / FADE_OUT));
      if (this.timer >= FADE_OUT) {
        this.player.teleport(this.target.x, this.target.y, this.target.z);
        this.onRespawn?.();
        this.state = 'hold';
        this.timer = 0;
      }
    } else if (this.state === 'hold') {
      if (this.timer >= HOLD) {
        this.state = 'in';
        this.timer = 0;
        this.input.enabled = true;
      }
    } else {
      this.fade.style.opacity = String(Math.max(0, 1 - this.timer / FADE_IN));
      if (this.timer >= FADE_IN) this.state = 'idle';
    }
  }
}

/** Expanding ring + a few droplets. */
class Splash {
  private readonly ring: THREE.Mesh;
  private readonly drops: THREE.InstancedMesh;
  private readonly dropVel: THREE.Vector3[] = [];
  private readonly dropPos: THREE.Vector3[] = [];
  private t = Infinity;
  private readonly m = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    this.ring.renderOrder = 2;
    this.drops = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.12, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#e8f4f2' }),
      14,
    );
    this.drops.visible = false;
    for (let i = 0; i < 14; i++) {
      this.dropVel.push(new THREE.Vector3());
      this.dropPos.push(new THREE.Vector3());
    }
    scene.add(this.ring, this.drops);
  }

  play(at: THREE.Vector3): void {
    this.t = 0;
    this.ring.position.copy(at);
    this.drops.visible = true;
    for (let i = 0; i < this.dropVel.length; i++) {
      const a = (i / this.dropVel.length) * Math.PI * 2;
      this.dropVel[i].set(
        Math.cos(a) * (1.5 + Math.random()),
        5 + Math.random() * 3,
        Math.sin(a) * (1.5 + Math.random()),
      );
      this.dropPos[i].copy(at);
    }
  }

  update(dt: number): void {
    if (this.t > 1.2) {
      this.drops.visible = false;
      (this.ring.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }
    this.t += dt;
    const s = 0.5 + this.t * 5;
    this.ring.scale.set(s, 1, s);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 - this.t);
    for (let i = 0; i < this.dropVel.length; i++) {
      this.dropVel[i].y -= 25 * dt;
      this.dropPos[i].addScaledVector(this.dropVel[i], dt);
      this.m.makeTranslation(this.dropPos[i]);
      this.drops.setMatrixAt(i, this.m);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }
}

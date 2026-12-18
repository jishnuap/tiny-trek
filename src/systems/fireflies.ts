/**
 * Lumi's fireflies: a little swarm of glowing dots that follows her lantern while she lights
 * the flower lamps, and stretches into a drifting trail pointing at the next unlit one (in the quest's order).
 * One Points draw call.
 */
import * as THREE from 'three';
import { heightAt } from '../world/layout';

const COUNT = 24;

export class Fireflies {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly phase: number[] = [];
  private readonly centre = new THREE.Vector3();
  private level = 0;
  private readonly dir = new THREE.Vector3();
  private readonly toward = new THREE.Vector3();
  on = false;

  constructor() {
    this.pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) this.phase.push(Math.random() * 100);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const m = new THREE.PointsMaterial({
      color: '#fff6a0',
      size: 0.8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      // Normal blending: additive glow vanishes against the sunny lawn.
      blending: THREE.NormalBlending,
      map: dotTexture(),
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  /** `lead`: where the trail should point (null: just circle her). */
  update(dt: number, time: number, follow: THREE.Vector3, lead: THREE.Vector3 | null = null): void {
    this.level += ((this.on ? 1 : 0) - this.level) * (1 - Math.exp(-2 * dt));
    this.points.visible = this.level > 0.01;
    if (!this.points.visible) {
      this.centre.copy(follow);
      return;
    }
    // The swarm drifts after her, lagging a little.
    this.centre.lerp(follow, 1 - Math.exp(-2.5 * dt));
    // Direction to the next lamp, eased so the trail swings round gently.
    if (lead) {
      this.toward.set(lead.x - follow.x, 0, lead.z - follow.z);
      const far = this.toward.length();
      this.toward.multiplyScalar(far > 3 ? 1 / far : 0);
    } else this.toward.set(0, 0, 0);
    this.dir.lerp(this.toward, 1 - Math.exp(-1.5 * dt));
    const leading = this.dir.length();
    // Never stream past the lamp.
    const reach = lead
      ? Math.max(0, Math.min(16, Math.hypot(lead.x - follow.x, lead.z - follow.z) - 1))
      : 0;
    for (let i = 0; i < COUNT; i++) {
      const p = this.phase[i];
      const t = time * (0.6 + (i % 5) * 0.12) + p;
      const r = 0.9 + Math.sin(t * 0.7 + p) * 0.5;
      // Two thirds of the swarm streams ahead along the way, just over the grass.
      const ahead = i % 3 !== 0 ? ((time * 0.3 + p) % 1) * reach * leading : 0;
      const cx = this.centre.x + this.dir.x * (ahead + 1.2 * leading);
      const cz = this.centre.z + this.dir.z * (ahead + 1.2 * leading);
      const rr = r * (1 - 0.5 * Math.min(1, ahead / 3));
      this.pos[i * 3] = cx + Math.cos(t) * rr;
      const lift = 1.5 - 0.2 * Math.min(1, ahead / 6);
      // Dots out ahead follow the ground (up slopes, down dips); the rest stay round her.
      const base = ahead > 0.5 ? heightAt(cx, cz) : this.centre.y;
      this.pos[i * 3 + 1] = base + lift + Math.sin(t * 1.3 + p) * 0.4;
      this.pos[i * 3 + 2] = cz + Math.sin(t) * rr;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    const m = this.points.material as THREE.PointsMaterial;
    m.opacity = this.level * (0.75 + Math.sin(time * 6) * 0.25);
  }
}

function dotTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,235,1)');
  grad.addColorStop(0.3, 'rgba(255,236,110,0.95)');
  grad.addColorStop(0.6, 'rgba(240,200,60,0.35)');
  grad.addColorStop(1, 'rgba(240,200,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
